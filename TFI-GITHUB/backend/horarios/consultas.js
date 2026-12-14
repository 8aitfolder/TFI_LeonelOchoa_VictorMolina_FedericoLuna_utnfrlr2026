// Lectura y escritura de SOLICITUD, TURNO y RECUPERACION del practicante.
const base = require('../config/base');

// Lee turnos con lugares, si ya lo pidió y si esa hora ya la tiene.
async function listarTurnosDisponibles(idUsuario) {
  const [filas] = await base.query(`
    SELECT
      t.id_turno,
      t.dia,
      TIME_FORMAT(t.hora, '%H:%i') AS hora,
      u.nombre AS entrenador,
      t.tipo,
      GREATEST(t.cupo - (
        SELECT COUNT(*)
        FROM SOLICITUD s
        WHERE s.id_turno = t.id_turno
          AND s.estado IN ('aceptada', 'baja_pedida')
      ), 0) AS lugares,
      EXISTS (
        SELECT 1
        FROM SOLICITUD s
        WHERE s.id_turno = t.id_turno
          AND s.id_practicante = p.id_practicante
          AND s.estado IN ('pendiente', 'aceptada', 'baja_pedida')
      ) AS solicitado,
      EXISTS (
        SELECT 1
        FROM SOLICITUD s
        JOIN TURNO otro ON otro.id_turno = s.id_turno
        WHERE s.id_practicante = p.id_practicante
          AND s.estado IN ('pendiente', 'aceptada', 'baja_pedida')
          AND otro.dia = t.dia
          AND otro.hora = t.hora
          AND otro.id_turno <> t.id_turno
      ) AS ocupado
    FROM TURNO t
    JOIN ENTRENADOR e ON e.id_entrenador = t.id_entrenador
    JOIN USUARIO u ON u.id_usuario = e.id_usuario
    JOIN PRACTICANTE p ON p.id_usuario = ?
    ORDER BY FIELD(t.dia, 'lunes', 'martes', 'miercoles',
      'jueves', 'viernes', 'sabado', 'domingo'), t.hora, u.nombre
  `, [idUsuario]);
  return filas;
}

// Lee los pedidos del practicante de la sesión, del más nuevo al más viejo.
async function listarPedidosPracticante(idUsuario) {
  const [filas] = await base.query(`
    SELECT
      s.id_solicitud,
      t.dia,
      TIME_FORMAT(t.hora, '%H:%i') AS hora,
      u.nombre AS entrenador,
      s.estado
    FROM SOLICITUD s
    JOIN TURNO t ON t.id_turno = s.id_turno
    JOIN ENTRENADOR e ON e.id_entrenador = t.id_entrenador
    JOIN USUARIO u ON u.id_usuario = e.id_usuario
    JOIN PRACTICANTE p ON p.id_practicante = s.id_practicante
    WHERE p.id_usuario = ?
    ORDER BY s.id_solicitud DESC
  `, [idUsuario]);
  return filas;
}

// Lee los turnos fijos de hoy (aceptada o baja pedida) del practicante.
async function listarFijosHoy(idUsuario, dia) {
  const [filas] = await base.query(
    'SELECT p.id_practicante, t.id_turno, TIME_FORMAT(t.hora, \'%H:%i\') AS hora, u.nombre AS entrenador FROM SOLICITUD s ' +
    'JOIN TURNO t ON t.id_turno = s.id_turno JOIN ENTRENADOR e ON e.id_entrenador = t.id_entrenador ' +
    'JOIN USUARIO u ON u.id_usuario = e.id_usuario JOIN PRACTICANTE p ON p.id_practicante = s.id_practicante ' +
    'WHERE p.id_usuario = ? AND s.estado IN (\'aceptada\', \'baja_pedida\') AND t.dia = ? ORDER BY t.hora',
    [idUsuario, dia]
  );
  return filas;
}

// Lee las recuperaciones de hoy del practicante.
async function listarRecuperacionesHoy(idUsuario) {
  const [filas] = await base.query(
    'SELECT r.id_turno, TIME_FORMAT(tr.hora, \'%H:%i\') AS hora, r.motivo FROM RECUPERACION r ' +
    'JOIN TURNO tr ON tr.id_turno = r.id_turno_recuperacion ' +
    'JOIN PRACTICANTE p ON p.id_practicante = r.id_practicante ' +
    'WHERE p.id_usuario = ? AND r.fecha = CURDATE()',
    [idUsuario]
  );
  return filas;
}

// Lee las horas que el practicante ya tiene pedidas ese día.
async function listarHorasOcupadasHoy(idUsuario, dia) {
  const [filas] = await base.query(
    'SELECT TIME_FORMAT(t.hora, \'%H:%i\') AS hora FROM SOLICITUD s JOIN TURNO t ON t.id_turno = s.id_turno ' +
    'JOIN PRACTICANTE p ON p.id_practicante = s.id_practicante ' +
    'WHERE p.id_usuario = ? AND s.estado IN (\'pendiente\', \'aceptada\', \'baja_pedida\') AND t.dia = ?',
    [idUsuario, dia]
  );
  return filas;
}

// Lee turnos más tarde del mismo entrenador y día, con cupo del día.
async function listarTurnosMasTarde(idTurnoFijo) {
  const [filas] = await base.query(
    'SELECT t.id_turno, TIME_FORMAT(t.hora, \'%H:%i\') AS hora, t.cupo, ' +
    '(SELECT COUNT(*) FROM SOLICITUD s WHERE s.id_turno = t.id_turno AND s.estado IN (\'aceptada\', \'baja_pedida\')) AS aceptadas, ' +
    '(SELECT COUNT(*) FROM RECUPERACION r WHERE r.id_turno = t.id_turno AND r.fecha = CURDATE()) AS se_van, ' +
    '(SELECT COUNT(*) FROM RECUPERACION r WHERE r.id_turno_recuperacion = t.id_turno AND r.fecha = CURDATE()) AS llegan ' +
    'FROM TURNO t JOIN TURNO fijo ON fijo.id_turno = ? ' +
    'WHERE t.id_entrenador = fijo.id_entrenador AND t.dia = fijo.dia AND t.hora > fijo.hora ORDER BY t.hora',
    [idTurnoFijo]
  );
  return filas;
}

// Lee la ficha del practicante con cuota del mes. Bloquea la fila.
async function leerPracticanteConCuota(conexion, idUsuario) {
  const [filas] = await conexion.query(
    'SELECT p.id_practicante, p.estado, p.id_entrenador, EXISTS (' +
    'SELECT 1 FROM MOVIMIENTO m WHERE m.id_practicante = p.id_practicante AND m.tipo = \'cobro\' AND m.monto > 0 ' +
    'AND m.fecha >= DATE_FORMAT(CURDATE(), \'%Y-%m-01\') ' +
    'AND m.fecha < DATE_ADD(DATE_FORMAT(CURDATE(), \'%Y-%m-01\'), INTERVAL 1 MONTH)) AS cuota ' +
    'FROM PRACTICANTE p WHERE p.id_usuario = ? FOR UPDATE',
    [idUsuario]
  );
  return filas;
}

// Lee día y hora de los pedidos vigentes del practicante. Bloquea.
async function listarOcupadasPracticante(conexion, idPracticante) {
  const [filas] = await conexion.query(
    'SELECT t.dia, TIME_FORMAT(t.hora, \'%H:%i\') AS hora FROM SOLICITUD s ' +
    'JOIN TURNO t ON t.id_turno = s.id_turno ' +
    'WHERE s.id_practicante = ? AND s.estado IN (\'pendiente\', \'aceptada\', \'baja_pedida\') FOR UPDATE',
    [idPracticante]
  );
  return filas;
}

// Lee un turno por id. Bloquea la fila.
async function leerTurno(conexion, idTurno) {
  const [filas] = await conexion.query(
    'SELECT id_turno, id_entrenador, dia, TIME_FORMAT(hora, \'%H:%i\') AS hora, cupo FROM TURNO WHERE id_turno = ? FOR UPDATE',
    [idTurno]
  );
  return filas;
}

// True si ya hay pedido vigente de ese practicante a ese turno.
async function hayPedidoVigente(conexion, idPracticante, idTurno) {
  const [filas] = await conexion.query(
    'SELECT id_solicitud FROM SOLICITUD WHERE id_practicante = ? AND id_turno = ? AND estado IN (\'pendiente\', \'aceptada\', \'baja_pedida\')',
    [idPracticante, idTurno]
  );
  return filas.length > 0;
}

// Cuenta aceptadas y bajas pedidas del turno. Bloquea el cupo.
async function contarCupoTurno(conexion, idTurno) {
  const [cuenta] = await conexion.query(
    'SELECT COUNT(*) AS aceptadas FROM SOLICITUD WHERE id_turno = ? AND estado IN (\'aceptada\', \'baja_pedida\') FOR UPDATE',
    [idTurno]
  );
  return Number(cuenta[0].aceptadas);
}

// Inserta el pedido ya aceptado (auto-aceptación al pedir).
async function insertarSolicitudAceptada(conexion, idPracticante, idTurno) {
  await conexion.query(
    'INSERT INTO SOLICITUD (id_practicante, id_turno, estado) VALUES (?, ?, ?)',
    [idPracticante, idTurno, 'aceptada']
  );
}

// Si todavía no tiene entrenador, queda el del horario elegido.
async function asignarEntrenadorSiNulo(conexion, idEntrenador, idPracticante) {
  await conexion.query(
    'UPDATE PRACTICANTE SET id_entrenador = ? WHERE id_practicante = ? AND id_entrenador IS NULL',
    [idEntrenador, idPracticante]
  );
}

// Pide la baja de un turno aceptado del practicante. Devuelve filas afectadas.
async function pedirBajaAceptada(idSolicitud, idUsuario) {
  const [resultado] = await base.query(
    'UPDATE SOLICITUD s JOIN PRACTICANTE p ON p.id_practicante = s.id_practicante ' +
    'SET s.estado = \'baja_pedida\' WHERE s.id_solicitud = ? AND p.id_usuario = ? AND s.estado = \'aceptada\'',
    [idSolicitud, idUsuario]
  );
  return resultado.affectedRows;
}

// Lee el estado actual de un pedido del practicante.
async function leerEstadoPedido(idSolicitud, idUsuario) {
  const [filas] = await base.query(
    'SELECT s.estado FROM SOLICITUD s JOIN PRACTICANTE p ON p.id_practicante = s.id_practicante ' +
    'WHERE s.id_solicitud = ? AND p.id_usuario = ?',
    [idSolicitud, idUsuario]
  );
  return filas;
}

// Lee el turno fijo de hoy del practicante para recuperar. Bloquea.
async function leerFijoParaRecuperacion(conexion, idTurno, idUsuario, diaHoy) {
  const [filas] = await conexion.query(
    'SELECT s.id_practicante, p.estado, t.id_entrenador, t.dia, t.hora FROM SOLICITUD s ' +
    'JOIN TURNO t ON t.id_turno = s.id_turno JOIN PRACTICANTE p ON p.id_practicante = s.id_practicante ' +
    'WHERE s.id_turno = ? AND s.estado IN (\'aceptada\', \'baja_pedida\') AND p.id_usuario = ? AND t.dia = ? FOR UPDATE',
    [idTurno, idUsuario, diaHoy]
  );
  return filas;
}

// True si ya hay recuperación de ese turno fijo hoy.
async function hayRecuperacionHoy(conexion, idPracticante, idTurno) {
  const [filas] = await conexion.query(
    'SELECT id_recuperacion FROM RECUPERACION WHERE id_practicante = ? AND id_turno = ? AND fecha = CURDATE()',
    [idPracticante, idTurno]
  );
  return filas.length > 0;
}

// Lee un turno más tarde del mismo entrenador y día. Bloquea.
async function leerTurnoMasTarde(conexion, idNuevo, idEntrenador, dia, hora) {
  const [filas] = await conexion.query(
    'SELECT id_turno, cupo, hora FROM TURNO WHERE id_turno = ? AND id_entrenador = ? AND dia = ? AND hora > ? FOR UPDATE',
    [idNuevo, idEntrenador, dia, hora]
  );
  return filas;
}

// True si el practicante ya tiene esa hora con otro pedido vigente.
async function hayCruceHoraRecuperacion(conexion, idPracticante, dia, hora, idTurnoFijo) {
  const [filas] = await conexion.query(
    'SELECT 1 FROM SOLICITUD s JOIN TURNO t ON t.id_turno = s.id_turno ' +
    'WHERE s.id_practicante = ? AND s.estado IN (\'pendiente\', \'aceptada\', \'baja_pedida\') AND t.dia = ? AND t.hora = ? AND s.id_turno <> ?',
    [idPracticante, dia, hora, idTurnoFijo]
  );
  return filas.length > 0;
}

// Cupo del día en el turno de recuperación (aceptadas - se van + llegan).
async function ocupacionRecuperacion(conexion, idNuevo) {
  const [filas] = await conexion.query(
    'SELECT (SELECT COUNT(*) FROM SOLICITUD s WHERE s.id_turno = ? AND s.estado IN (\'aceptada\', \'baja_pedida\')) ' +
    '- (SELECT COUNT(*) FROM RECUPERACION r WHERE r.id_turno = ? AND r.fecha = CURDATE()) ' +
    '+ (SELECT COUNT(*) FROM RECUPERACION r WHERE r.id_turno_recuperacion = ? AND r.fecha = CURDATE()) AS n',
    [idNuevo, idNuevo, idNuevo]
  );
  return Number(filas[0].n);
}

// Guarda la recuperación de hoy.
async function insertarRecuperacion(conexion, idPracticante, idTurno, idNuevo, motivo) {
  await conexion.query(
    'INSERT INTO RECUPERACION (id_practicante, id_turno, id_turno_recuperacion, fecha, motivo) VALUES (?, ?, ?, CURDATE(), ?)',
    [idPracticante, idTurno, idNuevo, motivo]
  );
}

module.exports = {
  asignarEntrenadorSiNulo,
  contarCupoTurno,
  hayCruceHoraRecuperacion,
  hayPedidoVigente,
  hayRecuperacionHoy,
  insertarRecuperacion,
  insertarSolicitudAceptada,
  leerEstadoPedido,
  leerFijoParaRecuperacion,
  leerPracticanteConCuota,
  leerTurno,
  leerTurnoMasTarde,
  listarFijosHoy,
  listarHorasOcupadasHoy,
  listarOcupadasPracticante,
  listarPedidosPracticante,
  listarRecuperacionesHoy,
  listarTurnosDisponibles,
  listarTurnosMasTarde,
  ocupacionRecuperacion,
  pedirBajaAceptada
};
