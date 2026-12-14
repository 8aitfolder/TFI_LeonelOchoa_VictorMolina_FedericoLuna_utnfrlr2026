// Lectura y escritura de SOLICITUD para pedidos, bajas y la clase del entrenador.
const base = require('../config/base');

// Lista pedidos pendientes de los turnos de ese entrenador.
async function listarPedidosPendientes(idEntrenador) {
  const [filas] = await base.query(
    'SELECT s.id_solicitud, u.nombre, t.dia, TIME_FORMAT(t.hora, \'%H:%i\') AS hora ' +
    'FROM SOLICITUD s ' +
    'JOIN TURNO t ON t.id_turno = s.id_turno ' +
    'JOIN PRACTICANTE p ON p.id_practicante = s.id_practicante ' +
    'JOIN USUARIO u ON u.id_usuario = p.id_usuario ' +
    'WHERE t.id_entrenador = ? AND s.estado = \'pendiente\' ' +
    'ORDER BY s.id_solicitud DESC',
    [idEntrenador]
  );
  return filas;
}

// Lista pedidos de baja de los turnos de ese entrenador.
async function listarBajasPedidas(idEntrenador) {
  const [filas] = await base.query(
    'SELECT s.id_solicitud, u.nombre, t.dia, TIME_FORMAT(t.hora, \'%H:%i\') AS hora ' +
    'FROM SOLICITUD s ' +
    'JOIN TURNO t ON t.id_turno = s.id_turno ' +
    'JOIN PRACTICANTE p ON p.id_practicante = s.id_practicante ' +
    'JOIN USUARIO u ON u.id_usuario = p.id_usuario ' +
    'WHERE t.id_entrenador = ? AND s.estado = \'baja_pedida\' ' +
    'ORDER BY s.id_solicitud DESC',
    [idEntrenador]
  );
  return filas;
}

// Lista practicantes con pedido aceptado en los turnos de ese entrenador.
async function listarClaseAceptada(idEntrenador) {
  const [filas] = await base.query(
    'SELECT s.id_solicitud, u.nombre, t.dia, TIME_FORMAT(t.hora, \'%H:%i\') AS hora ' +
    'FROM SOLICITUD s ' +
    'JOIN TURNO t ON t.id_turno = s.id_turno ' +
    'JOIN PRACTICANTE p ON p.id_practicante = s.id_practicante ' +
    'JOIN USUARIO u ON u.id_usuario = p.id_usuario ' +
    'WHERE t.id_entrenador = ? AND s.estado = \'aceptada\' ' +
    'ORDER BY FIELD(t.dia, \'lunes\', \'martes\', \'miercoles\', \'jueves\', \'viernes\', \'sabado\', \'domingo\'), t.hora, u.nombre',
    [idEntrenador]
  );
  return filas;
}

// Lee el pedido con cupo, ficha y cuota del mes. Bloquea la fila.
async function leerPedidoParaAceptar(conexion, idSolicitud, idEntrenador) {
  const [fila] = await conexion.query(
    'SELECT s.estado, s.id_turno, s.id_practicante, t.dia, t.hora, t.cupo, p.estado AS ficha, EXISTS (' +
    'SELECT 1 FROM MOVIMIENTO m WHERE m.id_practicante = p.id_practicante AND m.tipo = \'cobro\' AND m.monto > 0 ' +
    'AND m.fecha >= DATE_FORMAT(CURDATE(), \'%Y-%m-01\') ' +
    'AND m.fecha < DATE_ADD(DATE_FORMAT(CURDATE(), \'%Y-%m-01\'), INTERVAL 1 MONTH)) AS cuota ' +
    'FROM SOLICITUD s JOIN TURNO t ON t.id_turno = s.id_turno ' +
    'JOIN PRACTICANTE p ON p.id_practicante = s.id_practicante ' +
    'WHERE s.id_solicitud = ? AND t.id_entrenador = ? FOR UPDATE',
    [idSolicitud, idEntrenador]
  );
  return fila;
}

// Cuenta aceptadas y bajas pedidas de ese turno. Bloquea el cupo.
async function contarCupoTurno(conexion, idTurno) {
  const [cuenta] = await conexion.query(
    'SELECT COUNT(*) AS aceptadas FROM SOLICITUD WHERE id_turno = ? AND estado IN (\'aceptada\', \'baja_pedida\') FOR UPDATE',
    [idTurno]
  );
  return cuenta[0].aceptadas;
}

// True si el practicante ya tiene esa hora con otro pedido vigente.
async function hayCruceHora(conexion, idPracticante, dia, hora, idSolicitud) {
  const [cruce] = await conexion.query(
    'SELECT 1 FROM SOLICITUD s JOIN TURNO t ON t.id_turno = s.id_turno ' +
    'WHERE s.id_practicante = ? AND s.estado IN (\'aceptada\', \'baja_pedida\') AND t.dia = ? AND t.hora = ? AND s.id_solicitud <> ? FOR UPDATE',
    [idPracticante, dia, hora, idSolicitud]
  );
  return cruce.length > 0;
}

// Pasa el pedido a aceptada.
async function marcarAceptada(conexion, idSolicitud) {
  await conexion.query(
    'UPDATE SOLICITUD SET estado = \'aceptada\' WHERE id_solicitud = ?',
    [idSolicitud]
  );
}

// Rechaza un pedido pendiente de ese entrenador. Devuelve filas afectadas.
async function rechazarPendiente(idSolicitud, idEntrenador) {
  const [resultado] = await base.query(
    'UPDATE SOLICITUD s JOIN TURNO t ON t.id_turno = s.id_turno ' +
    'SET s.estado = \'rechazada\' WHERE s.id_solicitud = ? AND t.id_entrenador = ? AND s.estado = \'pendiente\'',
    [idSolicitud, idEntrenador]
  );
  return resultado.affectedRows;
}

// Acepta la baja pedida: pasa a rechazada. Devuelve filas afectadas.
async function aceptarBajaPedida(idSolicitud, idEntrenador) {
  const [resultado] = await base.query(
    'UPDATE SOLICITUD s JOIN TURNO t ON t.id_turno = s.id_turno ' +
    'SET s.estado = \'rechazada\' WHERE s.id_solicitud = ? AND t.id_entrenador = ? AND s.estado = \'baja_pedida\'',
    [idSolicitud, idEntrenador]
  );
  return resultado.affectedRows;
}

// Rechaza la baja pedida: vuelve a aceptada. Devuelve filas afectadas.
async function rechazarBajaPedida(idSolicitud, idEntrenador) {
  const [resultado] = await base.query(
    'UPDATE SOLICITUD s JOIN TURNO t ON t.id_turno = s.id_turno ' +
    'SET s.estado = \'aceptada\' WHERE s.id_solicitud = ? AND t.id_entrenador = ? AND s.estado = \'baja_pedida\'',
    [idSolicitud, idEntrenador]
  );
  return resultado.affectedRows;
}

// Da de baja a un aceptado: pasa a rechazada. Devuelve filas afectadas.
async function darBajaAceptada(idSolicitud, idEntrenador) {
  const [resultado] = await base.query(
    'UPDATE SOLICITUD s JOIN TURNO t ON t.id_turno = s.id_turno ' +
    'SET s.estado = \'rechazada\' WHERE s.id_solicitud = ? AND t.id_entrenador = ? AND s.estado = \'aceptada\'',
    [idSolicitud, idEntrenador]
  );
  return resultado.affectedRows;
}

module.exports = {
  aceptarBajaPedida,
  contarCupoTurno,
  darBajaAceptada,
  hayCruceHora,
  leerPedidoParaAceptar,
  listarBajasPedidas,
  listarClaseAceptada,
  listarPedidosPendientes,
  marcarAceptada,
  rechazarBajaPedida,
  rechazarPendiente
};
