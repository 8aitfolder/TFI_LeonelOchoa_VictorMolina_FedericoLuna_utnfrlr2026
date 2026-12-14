// Correr desde backend: npm test.
// Cada caso pega por HTTP y mira qué quedó en MySQL. ATLAS_QA_ORIGINAL sirve para comparar con el server viejo.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { conEntorno } = require('./entorno');
const { clave, unica, administrador, persona, ingresar } = require('./datos');
const { ejercicios, rutinas } = require('./rutinas');
const { agenda, cierre } = require('./horarios');

async function consultasAnteriores(ctx) {
  const { sql } = ctx;
  const e = await persona(ctx, 'Profe historial');
  const p = await persona(ctx, 'Alumno historial', e);
  // El ingreso todavía no abrió una página de rol ni disparó las reglas diarias.
  await sql(`INSERT INTO CONSULTA (id_practicante, id_entrenador, pregunta, respuesta, fecha)
    VALUES (?, ?, 'Pregunta reciente', 'Respuesta reciente', NOW() - INTERVAL 1 DAY),
           (?, ?, 'Pregunta vencida', NULL, NOW() - INTERVAL 8 DAY)`, [p.id, e.id, p.id, e.id]);
  const ruta = '/practicante/menu.html?chat=' + e.id_usuario;
  for (let vez = 0; vez < 2; vez++) {
    const pagina = await p.sesion.html(ruta);
    assert.match(pagina, /Pregunta reciente/);
    assert.match(pagina, /Respuesta reciente/);
    assert.doesNotMatch(pagina, /Pregunta vencida/);
    assert.deepEqual(await sql('SELECT id_autor, texto FROM MENSAJE ORDER BY id_mensaje'), [
      { id_autor: p.id_usuario, texto: 'Pregunta reciente' }, { id_autor: e.id_usuario, texto: 'Respuesta reciente' }
    ]);
    assert.deepEqual(await sql('SELECT id_consulta FROM CONSULTA'), []);
  }
}

async function sesiones(ctx) {
  const sinSesion = ctx.cliente();
  assert.match(await sinSesion.html('/'), /name="usuario"/);
  for (const [campos, aviso] of [
    [{ usuario: '', contrasena: '' }, 'Faltan el usuario o la contraseña.'],
    [{ usuario: 'inexistente', contrasena: clave }, 'Usuario o contraseña no coinciden.']
  ]) assert.ok((await sinSesion.html('/ingreso', campos)).includes(aviso));
  const admin = await administrador(ctx);
  const e = await persona(ctx, 'Profe sesiones');
  const p = await persona(ctx, 'Alumno sesiones', e);
  const personas = [admin, e, p];
  for (const quien of personas) {
    const ruta = `/${quien.rol}/menu.html`;
    await sinSesion.redirige(ruta, undefined, '/', 302);
    const pagina = await quien.sesion.html(ruta);
    assert.ok(pagina.includes(': ' + quien.nombre + '</p>'));
    assert.match(pagina, /<section id="chat"/);
    assert.equal(pagina.split('/js/compartido/tablas.js').length - 1, 1);
    for (const otro of personas.filter(x => x !== quien)) {
      await quien.sesion.redirige(`/${otro.rol}/menu.html`, undefined, ruta, 302);
      await quien.sesion.redirige(`/${otro.rol}/mensaje`, { texto: 'Sin permiso', id_usuario: otro.id_usuario }, ruta, 302);
    }
    await quien.sesion.redirige('/salir', undefined, '/', 302);
    await quien.sesion.redirige(ruta, undefined, '/', 302);
  }
  assert.deepEqual(await ctx.sql('SELECT id_mensaje FROM MENSAJE WHERE texto=?', ['Sin permiso']), []);
  const adminOtraVez = await ingresar(ctx, {
    correo: admin.correo,
    clave: 'atlas2026',
    rol: 'administrador'
  });
  const practicanteOtraVez = await ingresar(ctx, p);
  await adminOtraVez.redirige(
    '/administrador/mensaje',
    { texto: 'Aviso al practicante', id_usuario: p.id_usuario },
    '/administrador/menu.html?aviso=enviado&chat=' + p.id_usuario + '#chat',
    303
  );
  const recibidos = await practicanteOtraVez.html('/practicante/menu.html');
  assert.match(recibidos, /chat-pendiente/);
  assert.match(recibidos, /chat-ico-nuevo/);
  assert.match(recibidos, /aria-label="Mensaje sin responder"/);
  assert.match(recibidos, /Aviso al practicante/);
  const orden = recibidos.match(/id="lista-chats-iniciados"[\s\S]*?<\/nav>/)[0];
  assert.match(orden, /^[\s\S]*?class="chat-item chat-pendiente/, 'Los no respondidos van al frente de la lista');
  const abierto = await practicanteOtraVez.html('/practicante/menu.html?chat=' + admin.id_usuario);
  assert.match(abierto, /mensaje-ajeno/);
  assert.doesNotMatch(abierto, /chat-pendiente/);
  assert.doesNotMatch(abierto, /chat-ico-nuevo/);
  const yaVisto = await practicanteOtraVez.html('/practicante/menu.html');
  assert.doesNotMatch(yaVisto, /chat-pendiente/);
  assert.doesNotMatch(yaVisto, /chat-ico-nuevo/);
  await practicanteOtraVez.redirige('/salir', undefined, '/', 302);
  const trasReingreso = await ingresar(ctx, p);
  const menuTrasSalir = await trasReingreso.html('/practicante/menu.html');
  assert.doesNotMatch(menuTrasSalir, /chat-pendiente/);
  assert.doesNotMatch(menuTrasSalir, /chat-ico-nuevo/);
  await sinSesion.redirige('/ingreso', { usuario: e.nombre, contrasena: clave }, '/entrenador/menu.html', 302);
  await ctx.sql('UPDATE USUARIO SET nombre=? WHERE id_usuario=?', [e.nombre, p.id_usuario]);
  const ambiguo = ctx.cliente();
  assert.match(await ambiguo.html('/ingreso', { usuario: e.nombre, contrasena: clave }), /Entrá con el correo/);
  await ambiguo.redirige('/entrenador/menu.html', undefined, '/', 302);
}

async function altas(ctx) {
  const { sesion: a } = await administrador(ctx);
  const { sql } = ctx;
  const darAlta = async (rol, nombre, extras, ruta = '/administrador/alta') => {
    const datos = { rol, nombre, correo: nombre + '@prueba.invalid', contrasena: clave, ...extras };
    await a.redirige(ruta, datos, `/administrador/alta.html?aviso=guardado&rol=${rol}`);
    const u = await unica(sql, 'SELECT id_usuario, rol FROM USUARIO WHERE correo=?', [datos.correo]);
    assert.equal(u.rol, rol);
    return { ...datos, ...u, clave };
  };
  const admin = await darAlta('administrador', 'AltaAdmin');
  const entrenador = await darAlta('entrenador', 'AltaProfe', {}, '/administrador/alta-entrenador');
  const { id_entrenador } = await unica(sql, 'SELECT id_entrenador FROM ENTRENADOR WHERE id_usuario=?', [entrenador.id_usuario]);
  assert.equal((await a.html('/administrador/alta.html?rol=practicante')).includes('id_entrenador'), false);
  const p = await darAlta('practicante', 'AltaAlumno', { id_entrenador, estado: 'activo' });
  const sinProfe = await darAlta('practicante', 'AltaSinProfe', { estado: 'activo' });
  const fichaSin = await unica(sql, 'SELECT id_entrenador, estado FROM PRACTICANTE WHERE id_usuario=?', [sinProfe.id_usuario]);
  assert.deepEqual(fichaSin, { id_entrenador: null, estado: 'activo' });
  assert.match(await a.html('/administrador/alta.html?aviso=guardado&rol=practicante'), /Usuario Creado Correctamente/);
  const ficha = () => unica(sql, 'SELECT id_practicante, id_entrenador, estado, cuota_al_dia FROM PRACTICANTE WHERE id_usuario=?', [p.id_usuario]);
  const inicial = await ficha();
  assert.deepEqual(inicial, { id_practicante: inicial.id_practicante, id_entrenador: null, estado: 'activo', cuota_al_dia: 0 });
  await a.redirige('/administrador/alta', p, '/administrador/alta.html?aviso=correo&rol=practicante');
  for (const [estado, aviso] of [['inactivo', 'baja'], ['activo', 'alta']]) {
    await a.redirige('/administrador/fichas/estado', { estado, id_practicante: inicial.id_practicante },
      '/administrador/fichas.html?ver=practicantes&aviso=' + aviso);
    assert.equal((await ficha()).estado, estado);
    assert.ok((await a.html('/administrador/fichas.html')).includes(`AltaAlumno</p><p class="ficha-dato">${estado} · Cuota no`));
  }
  const nuevaSesion = await ingresar(ctx, admin);
  assert.match(await nuevaSesion.html('/administrador/menu.html'), /Administrador: AltaAdmin/);
}

async function caja(ctx) {
  const { sql } = ctx;
  const admin = await administrador(ctx);
  const a = admin.sesion;
  const p = await persona(ctx, 'Alumno caja', await persona(ctx, 'Profe caja'));
  const { fecha, anterior } = await unica(sql, `SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS fecha,
    DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 1 MONTH), '%Y-%m-01') AS anterior`);
  const cobro = { fecha, tipo: 'cobro', concepto: 'Cuota caja', monto: '128.30', metodo_pago: 'debito', id_practicante: p.id };
  const cuota = async () => (await unica(sql, 'SELECT cuota_al_dia FROM PRACTICANTE WHERE id_practicante=?', [p.id])).cuota_al_dia;
  const guardar = (ruta, datos, aviso) => a.redirige('/administrador/' + ruta, datos, '/administrador/caja.html?aviso=' + aviso);
  for (const [cambio, aviso] of [[{ id_practicante: '' }, 'practicante'], [{ monto: 0 }, 'monto'],
    [{ fecha: '2026-02-30' }, 'fecha'], [{ metodo_pago: 'otro' }, 'metodo']]) {
    await guardar('caja', { ...cobro, ...cambio }, aviso + '#cobro');
  }
  assert.deepEqual(await sql('SELECT id_movimiento FROM MOVIMIENTO'), []);
  await guardar('cobro', { ...cobro, fecha: anterior, monto: '98.00' }, 'guardado#cobro');
  assert.equal(await cuota(), 0, 'Un cobro anterior no paga este mes');
  await guardar('caja', cobro, 'guardado#cobro');
  assert.equal(await cuota(), 1);
  await guardar('pago', {
    fecha, monto: '19.05', concepto: 'Arreglo de banco', metodo_pago: 'otro'
  }, 'metodo#pago');
  await guardar('pago', {
    fecha, monto: '19.05', concepto: 'Arreglo de banco', metodo_pago: 'efectivo'
  }, 'guardado#pago');
  assert.deepEqual(await sql(`SELECT id_usuario,id_practicante,concepto,monto,metodo_pago,tipo FROM MOVIMIENTO
    WHERE fecha=? ORDER BY id_movimiento`, [fecha]), [
    { id_usuario: admin.id_usuario, id_practicante: p.id, concepto: 'Cuota caja', monto: '128.30', metodo_pago: 'debito', tipo: 'cobro' },
    { id_usuario: admin.id_usuario, id_practicante: null, concepto: 'Arreglo de banco', monto: '19.05', metodo_pago: 'efectivo', tipo: 'pago' }
  ]);
  assert.equal(await cuota(), 1);
  const pagina = await a.html('/administrador/caja.html?mes=' + fecha.slice(0, 7));
  for (const [id, importe] of Object.entries({
    esperado: '$\u00a00,00',
    cobros: '$\u00a0128,30',
    pagos: '$\u00a019,05',
    resultado: '$\u00a0109,25'
  })) {
    assert.ok(pagina.includes(`id="${id}"`) && pagina.includes(importe), `${id} del mes`);
  }
  assert.match(await a.html('/administrador/fichas.html'), /Alumno caja<\/p><p class="ficha-dato">activo · Cuota sí/);
  await a.redirige('/administrador/cuota', { valor: '0' }, '/administrador/caja.html?aviso=monto#cuota');
  assert.deepEqual(await sql('SELECT valor FROM CUOTA'), []);
  await a.redirige('/administrador/cuota', { valor: '15000.50' }, '/administrador/caja.html?aviso=cuota#cuota');
  assert.equal(Number((await unica(sql, 'SELECT valor FROM CUOTA WHERE id_cuota=1')).valor), 15000.5);
  const conCuota = await a.html('/administrador/caja.html?mes=' + fecha.slice(0, 7));
  assert.match(conCuota, /id="valor-cuota">\$\u00a015\.000,50/);
  assert.match(conCuota, /id="monto-cobro"[^>]*value="15000.50"/);
}

test('Atlas: contratos HTTP y persistencia MySQL', async t => {
  await conEntorno(async ctx => {
    // Primero el pase de consultas; después el resto, cuando ya hay sesión.
    await t.test('consulta previa, caducidad y migración sin duplicar', () => consultasAnteriores(ctx));
    await t.test('ingreso por nombre y correo, tres roles, permisos y salida', () => sesiones(ctx));
    await t.test('altas de tres roles, duplicado, entrenador y estado de ficha', () => altas(ctx));
    await t.test('validación de caja, cuota del mes, pago y resultado', () => caja(ctx));
    await t.test('ejercicios propios, comunes y aislamiento entre entrenadores', () => ejercicios(ctx));
    await t.test('rutina, orden, consejos, asignación compartida y retiro', () => rutinas(ctx));
    await t.test('agenda, pedido, cupo, baja y recuperación del día', () => agenda(ctx));
    await t.test('cierre de rutina al cambiar ficha después del último turno', (sub) => cierre(ctx, sub));
  });
});
