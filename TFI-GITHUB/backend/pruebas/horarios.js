// Recorre los estados del turno fijo y distingue la recuperación de hoy del horario semanal.
const assert = require('node:assert/strict');
const { persona, unica, conCuota, administrador } = require('./datos');
const dias = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];

async function agenda(ctx) {
  const { sql } = ctx;
  const e = await persona(ctx, 'Profe agenda');
  const otro = await persona(ctx, 'Profe otra agenda');
  const p = await persona(ctx, 'Alumno agenda', e);
  const segundo = await persona(ctx, 'Espera agenda', e);
  const dia = dias[new Date().getDay()];
  const calendario = '/entrenador/agenda.html?dia=' + dia;
  const datos = { dia, hora: ['10:00', '13:00'], cupo: 1, tipo: 'con entrenador' };
  await e.sesion.redirige('/entrenador/agenda', datos, calendario + '&aviso=guardado');
  await e.sesion.redirige('/entrenador/agenda', datos, calendario + '&aviso=duplicado');
  const turnos = await sql('SELECT id_turno, TIME_FORMAT(hora, "%H:%i") AS hora, cupo, tipo FROM TURNO WHERE id_entrenador=? AND dia=? ORDER BY hora', [e.id, dia]);
  assert.deepEqual(turnos.map(x => [x.hora, x.cupo, x.tipo]), [['10:00', 1, datos.tipo], ['13:00', 1, datos.tipo]]);
  const [fijo, tarde] = turnos.map(x => x.id_turno);
  const horarios = '/practicante/horarios.html?dia=' + dia;
  const pedir = (alumno, aviso) => alumno.sesion.redirige('/practicante/horarios', { id_turno: fijo, dia }, horarios + '&aviso=' + aviso);
  await pedir(p, 'sin_cuota');
  assert.deepEqual(await sql('SELECT id_solicitud FROM SOLICITUD WHERE id_turno=?', [fijo]), []);
  await conCuota(ctx, p);
  await conCuota(ctx, segundo);
  await pedir(p, 'solicitado');
  await pedir(p, 'duplicado');
  await pedir(segundo, 'solicitado');
  const solicitud = alumno => unica(sql, 'SELECT id_solicitud,estado FROM SOLICITUD WHERE id_practicante=? AND id_turno=?', [alumno.id, fijo]);
  const { id_solicitud, estado } = await solicitud(p);
  assert.equal(estado, 'pendiente');
  const enEspera = (await solicitud(segundo)).id_solicitud;
  const solicitudes = '/entrenador/solicitudes';
  const gestionar = (profe, accion, id, aviso) => profe.sesion.redirige(solicitudes + '/' + accion,
    { id_solicitud: id, confirmar: 'si' }, solicitudes + '.html?aviso=' + aviso);
  await e.sesion.redirige(solicitudes + '/aceptar', { id_solicitud }, solicitudes + '.html?confirmar=' + id_solicitud + '&accion=aceptar');
  assert.equal((await solicitud(p)).estado, 'pendiente');
  await gestionar(otro, 'aceptar', id_solicitud, 'ajena');
  await gestionar(e, 'aceptar', id_solicitud, 'aceptada');
  await gestionar(e, 'aceptar', id_solicitud, 'ya');
  assert.equal((await solicitud(p)).estado, 'aceptada');
  await gestionar(e, 'aceptar', enEspera, 'lleno');
  assert.equal((await solicitud(segundo)).estado, 'pendiente');
  assert.match(await e.sesion.html(calendario), /Cupo 1 · 1 · 0/);

  // Sólo se cambia la asistencia de hoy: el fijo sigue aceptado y visible en la semana.
  const cambio = { id_turno: fijo, id_turno_recuperacion: tarde, motivo: 'Cambio laboral' };
  await p.sesion.redirige('/practicante/recuperacion', { ...cambio, id_turno_recuperacion: fijo }, '/practicante/horarios.html?aviso=sin_tarde');
  await p.sesion.redirige('/practicante/recuperacion', cambio, '/practicante/horarios.html?aviso=recuperado');
  await p.sesion.redirige('/practicante/recuperacion', cambio, '/practicante/horarios.html?aviso=ya_hoy');
  assert.deepEqual(await sql('SELECT id_turno,id_turno_recuperacion,motivo FROM RECUPERACION WHERE id_practicante=? AND fecha=CURDATE()', [p.id]), [cambio]);
  assert.equal((await solicitud(p)).estado, 'aceptada');
  assert.match(await p.sesion.html(horarios), /10:00 pasa a las 13:00\. Cambio laboral/);
  const menu = await p.sesion.html('/practicante/menu.html');
  assert.match(menu, /id="lista-horarios-hoy"><tr><td>13:00/);
  assert.ok(menu.includes(`id="lista-horarios-semana"><tr><td>${dia}</td><td>10:00`));

  const baja = '/practicante/horarios/baja';
  await p.sesion.redirige(baja, { id_solicitud, dia }, horarios + '&confirmar_baja=' + id_solicitud);
  assert.match(await p.sesion.html(horarios + '&confirmar_baja=' + id_solicitud), /¿Pedís la baja de/);
  assert.equal((await solicitud(p)).estado, 'aceptada');
  const pedirBaja = () => p.sesion.redirige(baja, { id_solicitud, dia, confirmar: 'si' }, horarios + '&aviso=baja_pedida');
  await pedirBaja();
  assert.equal((await solicitud(p)).estado, 'baja_pedida');
  await gestionar(e, 'aceptar', enEspera, 'lleno');
  await gestionar(e, 'rechazar-baja', id_solicitud, 'baja_no');
  assert.equal((await solicitud(p)).estado, 'aceptada');
  await pedirBaja();
  await gestionar(e, 'aceptar-baja', id_solicitud, 'baja_ok');
  assert.equal((await solicitud(p)).estado, 'rechazada');
  await gestionar(e, 'aceptar', enEspera, 'aceptada');
  assert.equal((await solicitud(segundo)).estado, 'aceptada');

  // Una ficha inactiva suelta la plaza, y quitar el turno retira sus filas relacionadas.
  const admin = await administrador(ctx);
  await admin.sesion.redirige('/administrador/fichas/estado', { id_practicante: segundo.id, estado: 'inactivo' },
    '/administrador/fichas.html?ver=practicantes&aviso=baja');
  assert.equal((await solicitud(segundo)).estado, 'rechazada');
  await pedir(segundo, 'inactivo');
  await e.sesion.redirige('/entrenador/agenda/sacar', { dia, sacar_hora: '10:00', confirmar: 'si' }, calendario + '&aviso=sacado');
  assert.deepEqual(await sql('SELECT id_turno FROM TURNO WHERE id_entrenador=?', [e.id]), [{ id_turno: tarde }]);
  assert.deepEqual(await sql('SELECT id_solicitud FROM SOLICITUD WHERE id_turno=?', [fijo]), []);
  assert.deepEqual(await sql('SELECT id_recuperacion FROM RECUPERACION WHERE id_turno=?', [fijo]), []);
}

// Construye una clase ya asignada y mueve sólo el reloj de Node. MySQL conserva su día real.
// Guardar el estado de la ficha ejecuta la misma regla de cierre sin esperar al próximo día.
async function cierre(ctx, t) {
  const { sql } = ctx;
  const admin = await administrador(ctx);
  const e = await persona(ctx, 'Profe cierre');
  const p = await persona(ctx, 'Alumno cierre', e);
  await conCuota(ctx, p);
  const { fecha } = await unica(sql, "SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS fecha");
  const antes = new Date(fecha + 'T13:59:00');
  const dia = dias[antes.getDay()];
  const turnos = [];
  for (const hora of ['10:00', '13:00']) {
    turnos.push((await sql("INSERT INTO TURNO (id_entrenador,dia,hora,cupo,tipo) VALUES (?,?,?,1,'libre')", [e.id, dia, hora])).insertId);
  }
  await sql("INSERT INTO SOLICITUD (id_practicante,id_turno,estado) VALUES (?,?,'aceptada')", [p.id, turnos[0]]);
  await sql("INSERT INTO RECUPERACION (id_practicante,id_turno,id_turno_recuperacion,fecha,motivo) VALUES (?,?,?,CURDATE(),'Cambio')", [p.id, ...turnos]);
  const r = (await sql("INSERT INTO RUTINA (id_entrenador,nombre,alimentacion,descanso_cuidado) VALUES (?,'Cierre diario','','')", [e.id])).insertId;
  await sql("INSERT INTO RUTINA_EJERCICIO (id_rutina,id_ejercicio,orden,series,repeticiones) SELECT ?,id_ejercicio,1,4,7 FROM EJERCICIO WHERE nombre='Press militar' AND id_entrenador IS NULL", [r]);
  await sql('INSERT INTO ASIGNACION (id_rutina,id_practicante) VALUES (?,?)', [r, p.id]);
  const asignaciones = () => sql('SELECT id_rutina FROM ASIGNACION WHERE id_practicante=?', [p.id]);
  const registros = () => sql('SELECT rutina,ejercicio,orden,series,repeticiones FROM REGISTRO WHERE id_practicante=? AND fecha=CURDATE()', [p.id]);
  const aplicar = () => admin.sesion.redirige('/administrador/fichas/estado', { id_practicante: p.id, estado: 'activo' },
    '/administrador/fichas.html?ver=practicantes&aviso=alta');
  t.mock.timers.enable({ apis: ['Date'], now: antes.getTime() });
  await aplicar();
  assert.deepEqual(await registros(), []);
  assert.deepEqual(await asignaciones(), [{ id_rutina: r }]);
  t.mock.timers.setTime(antes.getTime() + 60000);
  await aplicar();
  assert.deepEqual(await asignaciones(), []);
  // Reasignar el mismo día no duplica el registro ni consume la asignación nueva.
  await sql('INSERT INTO ASIGNACION (id_rutina,id_practicante) VALUES (?,?)', [r, p.id]);
  await aplicar();
  assert.deepEqual(await asignaciones(), [{ id_rutina: r }]);
  assert.deepEqual(await registros(), [{ rutina: 'Cierre diario', ejercicio: 'Press militar', orden: 1, series: 4, repeticiones: 7 }]);
  const menu = await p.sesion.html('/practicante/menu.html');
  assert.match(menu, /<h3>[^<]+\. Cierre diario<\/h3>[\s\S]+Press militar<\/td><td>4<\/td><td>7<\/td>/);
}

module.exports = { agenda, cierre };
