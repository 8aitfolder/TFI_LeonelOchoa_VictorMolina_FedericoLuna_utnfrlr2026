// Carga personas ficticias en la conexión temporal. Cada recorrido crea las suyas.
const assert = require('node:assert/strict');
const clave = 'clave-de-prueba';

async function unica(sql, consulta, parametros = []) {
  const filas = await sql(consulta, parametros);
  assert.equal(filas.length, 1, consulta);
  return filas[0];
}

// Abre una sesión HTTP independiente; usar correo evita confundir nombres repetidos.
async function ingresar(ctx, persona) {
  const sesion = ctx.cliente();
  await sesion.redirige('/ingreso', { usuario: persona.correo, contrasena: persona.clave },
    `/${persona.rol}/menu.html`, 302);
  return sesion;
}

async function administrador(ctx) {
  const [persona] = await ctx.sql("SELECT id_usuario, nombre, correo, rol FROM USUARIO WHERE correo = 'admin@atlas.local'");
  persona.clave = 'atlas2026'; // Administrador inicial del script de instalación.
  return { ...persona, sesion: await ingresar(ctx, persona) };
}

async function persona(ctx, nombre, entrenador) {
  const rol = entrenador ? 'practicante' : 'entrenador';
  const correo = nombre.replace(/\s+/g, '.') + '@prueba.invalid';
  const { insertId: id_usuario } = await ctx.sql('INSERT INTO USUARIO (nombre, correo, contrasena, rol) VALUES (?, ?, ?, ?)',
    [nombre, correo, clave, rol]);
  const { insertId: id } = entrenador
    ? await ctx.sql("INSERT INTO PRACTICANTE (id_usuario, id_entrenador, estado) VALUES (?, ?, 'activo')", [id_usuario, entrenador.id])
    : await ctx.sql('INSERT INTO ENTRENADOR (id_usuario) VALUES (?)', [id_usuario]);
  const datos = { id, id_usuario, nombre, correo, clave, rol };
  return { ...datos, sesion: await ingresar(ctx, datos) };
}

// En los recorridos que no prueban caja, prepara una cuota del mes directamente en MySQL.
async function conCuota(ctx, practicante) {
  await ctx.sql(`INSERT INTO MOVIMIENTO (id_usuario, id_practicante, fecha, concepto, monto, metodo_pago, tipo)
    SELECT id_usuario, ?, CURDATE(), 'Cuota de prueba', 1, 'efectivo', 'cobro' FROM USUARIO WHERE correo='admin@atlas.local'`,
  [practicante.id]);
  await ctx.sql('UPDATE PRACTICANTE SET cuota_al_dia=1 WHERE id_practicante=?', [practicante.id]);
}

module.exports = { clave, unica, ingresar, administrador, persona, conCuota };
