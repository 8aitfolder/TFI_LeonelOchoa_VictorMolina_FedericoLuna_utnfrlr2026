// Cada prueba: base MySQL nueva, app en un puerto libre, y al final se borra todo.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { once } = require('node:events');
const mysql = require('mysql2/promise');
const raiz = path.resolve(__dirname, '..');

// Primero el CREATE DATABASE; después las tablas. Así sabemos de quién es el esquema.
// Sin IF NOT EXISTS: si el nombre ya existía, no seguimos ni la borramos.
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

// Carga el server.js viejo como módulo, sin escuchar el puerto 3000.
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

// Cliente HTTP con su cookie; las redirecciones se miran a mano.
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

// Control sin base elegida. El pool de la app tiene que abrir exactamente el esquema de la prueba.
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
    // ATLAS_QA_ORIGINAL solo para comparar con un server.js viejo a propósito.
    // Si queda puesta de una corrida anterior, estas pruebas no miran app.js.
    const app = process.env.ATLAS_QA_ORIGINAL
      ? cargarOriginal(process.env.ATLAS_QA_ORIGINAL, nombre)
      : require('../app');
    if (process.env.ATLAS_QA_ORIGINAL) {
      console.warn('ATLAS_QA_ORIGINAL activo: se prueba el archivo de referencia, no app.js');
    } else {
      assert.ok(pools.includes(require('../config/base')));
    }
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
        // Es el mismo pool que usa config/base.js.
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
