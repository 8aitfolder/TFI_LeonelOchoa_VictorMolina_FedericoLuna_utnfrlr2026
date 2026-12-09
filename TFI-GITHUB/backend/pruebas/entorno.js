// Prepara un MySQL nuevo para cada corrida y publica una sola app en la interfaz local.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { once } = require('node:events');
const mysql = require('mysql2/promise');
const raiz = path.resolve(__dirname, '..');

// Separa el CREATE para conocer la propiedad del esquema incluso si luego falla una tabla.
// Quitar IF NOT EXISTS evita que una colisión habilite el borrado de una base preexistente.
function prepararScript(nombre) {
  const sql = fs.readFileSync(path.join(raiz, 'sql', 'crear_tablas.sql'), 'utf8');
  const crear = /^CREATE DATABASE IF NOT EXISTS atlas\b[^;]*;/gmi;
  const usar = /^USE atlas;/gmi;
  const [inicio] = [...sql.matchAll(crear)];
  assert.equal([...sql.matchAll(crear)].length, 1, 'Se esperaba un solo CREATE DATABASE de Atlas');
  assert.equal([...sql.matchAll(usar)].length, 1, 'Se esperaba un solo USE de Atlas');
  const tablas = sql.slice(inicio.index + inicio[0].length).replace(usar, `USE \`${nombre}\`;`);
  assert.match(tablas.trimStart(), new RegExp('^USE `' + nombre + '`;'));
  const resto = tablas.slice(tablas.indexOf(';') + 1).replace(/^ *--.*$/gm, '').replace(/'(?:''|[^'])*'/g, "''");
  assert.ok(!/\b(?:USE\s+|(?:DROP|ALTER|CREATE)\s+(?:DATABASE|SCHEMA)\b|`?atlas`?\s*\.)/i.test(resto),
    'El instalador contiene otra operación sobre esquemas');
  return { crear: inicio[0].replace(/IF NOT EXISTS atlas/i, '`' + nombre + '`'), tablas };
}

// Conserva las rutas de archivos, require y __dirname del original sin ejecutarlo en el puerto fijo.
function cargarOriginal(ruta, nombre) {
  const archivo = path.join(raiz, 'server.js');
  const original = fs.readFileSync(ruta, 'utf8');
  const literal = /database: 'atlas'/g;
  const escucha = /^app\.listen\(puerto, \(\) => \{\r?\n  console\.log\('Atlas publica las páginas en http:\/\/localhost:' \+ puerto\);\r?\n\}\);\s*$/gm;
  assert.equal([...original.matchAll(literal)].length, 1, 'La base del original no coincide');
  assert.equal([...original.matchAll(escucha)].length, 1, 'El arranque del original no coincide');
  const modulo = new Module(archivo, module);
  modulo.filename = archivo;
  modulo.paths = Module._nodeModulePaths(raiz);
  modulo._compile(original.replace(literal, `database: '${nombre}'`).replace(escucha, 'module.exports = app;'), archivo);
  return modulo.exports;
}

// Un cliente conserva su propia cookie y nunca sigue automáticamente una redirección.
function cliente(origen) {
  let cookie = '';
  async function pedir(ruta, datos) {
    const formulario = new URLSearchParams();
    for (const [clave, valor] of Object.entries(datos || {})) {
      for (const elemento of [].concat(valor)) formulario.append(clave, elemento);
    }
    const respuesta = await fetch(origen + ruta, {
      method: datos === undefined ? 'GET' : 'POST',
      headers: cookie ? { cookie } : {},
      body: datos === undefined ? undefined : formulario,
      redirect: 'manual',
      signal: AbortSignal.timeout(10000)
    });
    const sesion = respuesta.headers.get('set-cookie');
    if (sesion) cookie = sesion.split(';')[0];
    return {
      estado: respuesta.status, destino: respuesta.headers.get('location'),
      tipo: respuesta.headers.get('content-type'), cuerpo: await respuesta.text()
    };
  }
  return {
    pedir,
    async html(ruta, datos) {
      const r = await pedir(ruta, datos);
      assert.equal(r.estado, 200, ruta);
      assert.match(r.tipo, /^text\/html/);
      return r.cuerpo;
    },
    async redirige(ruta, datos, destino, estado = 303) {
      const r = await pedir(ruta, datos);
      assert.equal(r.estado, estado, ruta);
      assert.equal(r.destino, destino, ruta);
    }
  };
}

// La conexión de control arranca SIN esquema. El pool real de la app ni siquiera puede
// construirse con otro nombre, aunque el código bajo prueba ignore ATLAS_DB_NAME.
async function conEntorno(probar) {
  const nombre = 'atlas_qa_' + randomUUID().replace(/-/g, '');
  const script = prepararScript(nombre);
  const control = await mysql.createConnection({
    host: process.env.MYSQL_HOST || 'localhost',
    user: process.env.MYSQL_USER || 'root',
    password: process.env.MYSQL_PASSWORD || '',
    multipleStatements: true
  });
  let propio = false;
  let servidor;
  const pools = [];
  const crearPool = mysql.createPool;
  const baseAnterior = process.env.ATLAS_DB_NAME;
  try {
    await control.query(script.crear);
    propio = true;
    await control.query(script.tablas);
    const sql = async (consulta, parametros = []) => (await control.execute(consulta, parametros))[0];
    assert.equal((await sql('SELECT DATABASE() AS nombre'))[0].nombre, nombre);
    process.env.ATLAS_DB_NAME = nombre;
    mysql.createPool = (opciones) => {
      assert.equal(opciones.database, nombre, 'La aplicación intentó abrir otro esquema');
      const pool = crearPool(opciones);
      pools.push(pool);
      return pool;
    };
    const app = process.env.ATLAS_QA_ORIGINAL
      ? cargarOriginal(process.env.ATLAS_QA_ORIGINAL, nombre)
      : require('../app');
    if (!process.env.ATLAS_QA_ORIGINAL) assert.ok(pools.includes(require('../config/base')));
    assert.equal(pools.length, 1, 'La aplicación debe compartir el pool de la base temporal');
    servidor = app.listen(0, '127.0.0.1');
    await once(servidor, 'listening');
    const origen = 'http://127.0.0.1:' + servidor.address().port;
    await probar({ sql, cliente: () => cliente(origen) });
  } finally {
    try {
      if (servidor?.listening) await new Promise((ok, error) => servidor.close(e => e ? error(e) : ok()));
    } finally {
      mysql.createPool = crearPool;
      if (baseAnterior === undefined) delete process.env.ATLAS_DB_NAME;
      else process.env.ATLAS_DB_NAME = baseAnterior;
      try {
        // En la app refactorizada éste es exactamente el pool de require('../config/base').
        await Promise.all(pools.map(pool => pool.end()));
      } finally {
        try {
          if (propio) await control.query('DROP DATABASE `' + nombre + '`');
        } finally {
          await control.end();
        }
      }
    }
  }
}

module.exports = { conEntorno };
