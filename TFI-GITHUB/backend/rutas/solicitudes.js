// Aceptar o rechazar pedidos y bajas de la clase.
const rutas = require('express').Router();
const base = require('../config/base');
const { entrenadorDeSesion } = require('../comun/entrenador');
const { paginaSolicitudes } = require('../vistas/solicitudes');
const { ACEPTACION_MANUAL } = require('../comun/aceptacion');
const { noSePudoGuardar, noSePudoLeer } = require('../comun/errores');

// Abre los pedidos de los turnos del entrenador de la sesión.
rutas.get('/entrenador/solicitudes.html', async (req, res) => {
  try {
    const avisos = {
      aceptada: 'Quedó aceptada.',
      rechazada: 'Quedó rechazada.',
      baja_ok: 'Quedó la baja.',
      baja_no: 'La baja no se hizo. Sigue en la clase.',
      dada_baja: 'Quedó fuera de la clase.',
      lleno: 'No hay lugar. El pedido no cambió.',
      ocupada: 'Esa hora ya la tiene.',
      ya: 'Ese pedido ya estaba en ese estado.',
      ajena: 'Ese pedido no es de este entrenador.',
      sin_cuota: 'Falta la cuota de este mes.',
      inactivo: 'La ficha está inactiva.'
    };
    const aviso = Object.hasOwn(avisos, req.query.aviso) ? avisos[req.query.aviso] : '';
    await paginaSolicitudes(req, res, aviso);
  } catch (error) {
    noSePudoLeer(res, error);
  }
});

// Pasa el pedido a aceptada si queda lugar. Si no, no cambia el estado.
async function aceptarSolicitud(req, res) {
  const idSolicitud = Number(req.body.id_solicitud);
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  const destino = '/entrenador/solicitudes.html?aviso=';
  if (idEntrenador === null || !Number.isInteger(idSolicitud) || idSolicitud <= 0) {
    res.redirect(303, destino + 'ajena');
    return;
  }
  if (req.body.confirmar !== 'si') {
    res.redirect(303, '/entrenador/solicitudes.html?confirmar=' + idSolicitud + '&accion=aceptar');
    return;
  }
  const conexion = await base.getConnection();
  try {
    await conexion.beginTransaction();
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
    if (fila.length === 0) {
      await conexion.rollback();
      res.redirect(303, destino + 'ajena');
      return;
    }
    if (fila[0].estado === 'aceptada') {
      await conexion.rollback();
      res.redirect(303, destino + 'ya');
      return;
    }
    if (fila[0].estado !== 'pendiente') {
      await conexion.rollback();
      res.redirect(303, destino + 'ajena');
      return;
    }
    if (fila[0].ficha === 'inactivo') {
      await conexion.rollback();
      res.redirect(303, destino + 'inactivo');
      return;
    }
    if (!fila[0].cuota) {
      await conexion.rollback();
      res.redirect(303, destino + 'sin_cuota');
      return;
    }
    const [cuenta] = await conexion.query(
      'SELECT COUNT(*) AS aceptadas FROM SOLICITUD WHERE id_turno = ? AND estado IN (\'aceptada\', \'baja_pedida\') FOR UPDATE',
      [fila[0].id_turno]
    );
    if (cuenta[0].aceptadas >= fila[0].cupo) {
      await conexion.rollback();
      res.redirect(303, destino + 'lleno');
      return;
    }
    const [cruce] = await conexion.query(
      'SELECT 1 FROM SOLICITUD s JOIN TURNO t ON t.id_turno = s.id_turno ' +
      'WHERE s.id_practicante = ? AND s.estado IN (\'aceptada\', \'baja_pedida\') AND t.dia = ? AND t.hora = ? AND s.id_solicitud <> ? FOR UPDATE',
      [fila[0].id_practicante, fila[0].dia, fila[0].hora, idSolicitud]
    );
    if (cruce.length > 0) {
      await conexion.rollback();
      res.redirect(303, destino + 'ocupada');
      return;
    }
    await conexion.query(
      'UPDATE SOLICITUD SET estado = \'aceptada\' WHERE id_solicitud = ?',
      [idSolicitud]
    );
    await conexion.commit();
    res.redirect(303, destino + 'aceptada');
  } catch (error) {
    await conexion.rollback();
    noSePudoGuardar(res, error);
  } finally {
    conexion.release();
  }
}

rutas.post('/entrenador/solicitudes/aceptar', async (req, res) => {
  if (!ACEPTACION_MANUAL) {
    res.redirect(303, '/entrenador/solicitudes.html');
    return;
  }
  await aceptarSolicitud(req, res);
});

// Rechaza un pedido pendiente. No toca una aceptada ni una baja pedida.
rutas.post('/entrenador/solicitudes/rechazar', async (req, res) => {
  if (!ACEPTACION_MANUAL) {
    res.redirect(303, '/entrenador/solicitudes.html');
    return;
  }
  const idSolicitud = Number(req.body.id_solicitud);
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  const destino = '/entrenador/solicitudes.html?aviso=';
  if (idEntrenador === null || !Number.isInteger(idSolicitud) || idSolicitud <= 0) {
    res.redirect(303, destino + 'ajena');
    return;
  }
  if (req.body.confirmar !== 'si') {
    res.redirect(303, '/entrenador/solicitudes.html?confirmar=' + idSolicitud + '&accion=rechazar');
    return;
  }
  try {
    const [resultado] = await base.query(
      'UPDATE SOLICITUD s JOIN TURNO t ON t.id_turno = s.id_turno ' +
      'SET s.estado = \'rechazada\' WHERE s.id_solicitud = ? AND t.id_entrenador = ? AND s.estado = \'pendiente\'',
      [idSolicitud, idEntrenador]
    );
    res.redirect(303, destino + (resultado.affectedRows === 0 ? 'ajena' : 'rechazada'));
  } catch (error) {
    noSePudoGuardar(res, error);
  }
});

// Acepta la baja pedida por el practicante. El lugar queda libre.
rutas.post('/entrenador/solicitudes/aceptar-baja', async (req, res) => {
  const idSolicitud = Number(req.body.id_solicitud);
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  const destino = '/entrenador/solicitudes.html?aviso=';
  if (idEntrenador === null || !Number.isInteger(idSolicitud) || idSolicitud <= 0) {
    res.redirect(303, destino + 'ajena');
    return;
  }
  if (req.body.confirmar !== 'si') {
    res.redirect(303, '/entrenador/solicitudes.html?confirmar=' + idSolicitud + '&accion=aceptar_baja');
    return;
  }
  try {
    const [resultado] = await base.query(
      'UPDATE SOLICITUD s JOIN TURNO t ON t.id_turno = s.id_turno ' +
      'SET s.estado = \'rechazada\' WHERE s.id_solicitud = ? AND t.id_entrenador = ? AND s.estado = \'baja_pedida\'',
      [idSolicitud, idEntrenador]
    );
    res.redirect(303, destino + (resultado.affectedRows === 0 ? 'ajena' : 'baja_ok'));
  } catch (error) {
    noSePudoGuardar(res, error);
  }
});

// Rechaza la baja pedida. El practicante sigue en la clase.
rutas.post('/entrenador/solicitudes/rechazar-baja', async (req, res) => {
  const idSolicitud = Number(req.body.id_solicitud);
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  const destino = '/entrenador/solicitudes.html?aviso=';
  if (idEntrenador === null || !Number.isInteger(idSolicitud) || idSolicitud <= 0) {
    res.redirect(303, destino + 'ajena');
    return;
  }
  if (req.body.confirmar !== 'si') {
    res.redirect(303, '/entrenador/solicitudes.html?confirmar=' + idSolicitud + '&accion=rechazar_baja');
    return;
  }
  try {
    const [resultado] = await base.query(
      'UPDATE SOLICITUD s JOIN TURNO t ON t.id_turno = s.id_turno ' +
      'SET s.estado = \'aceptada\' WHERE s.id_solicitud = ? AND t.id_entrenador = ? AND s.estado = \'baja_pedida\'',
      [idSolicitud, idEntrenador]
    );
    res.redirect(303, destino + (resultado.affectedRows === 0 ? 'ajena' : 'baja_no'));
  } catch (error) {
    noSePudoGuardar(res, error);
  }
});

// Da de baja a un practicante de la clase. Pide confirmación.
rutas.post('/entrenador/solicitudes/dar-baja', async (req, res) => {
  const idSolicitud = Number(req.body.id_solicitud);
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  const destino = '/entrenador/solicitudes.html?aviso=';
  if (idEntrenador === null || !Number.isInteger(idSolicitud) || idSolicitud <= 0) {
    res.redirect(303, destino + 'ajena');
    return;
  }
  if (req.body.confirmar !== 'si') {
    res.redirect(303, '/entrenador/solicitudes.html?confirmar=' + idSolicitud + '&accion=dar_baja');
    return;
  }
  try {
    const [resultado] = await base.query(
      'UPDATE SOLICITUD s JOIN TURNO t ON t.id_turno = s.id_turno ' +
      'SET s.estado = \'rechazada\' WHERE s.id_solicitud = ? AND t.id_entrenador = ? AND s.estado = \'aceptada\'',
      [idSolicitud, idEntrenador]
    );
    res.redirect(303, destino + (resultado.affectedRows === 0 ? 'ajena' : 'dada_baja'));
  } catch (error) {
    noSePudoGuardar(res, error);
  }
});

module.exports = rutas;
