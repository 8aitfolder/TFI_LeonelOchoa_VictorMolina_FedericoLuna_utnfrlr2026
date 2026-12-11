// Pedir turno, pedir baja y anotar la recuperación del día.
const rutas = require('express').Router();
const base = require('../config/base');
const { diaDeHoy } = require('../comun/fechas');
const { diaPedido, idsDePedido } = require('../comun/horarios');
const { paginaHorariosPracticante } = require('../vistas/horarios');
const { noSePudoGuardar, noSePudoLeer } = require('../comun/errores');

// Abre los horarios y pedidos del practicante de la sesión.
rutas.get('/practicante/horarios.html', async (req, res) => {
  try {
    const avisos = {
      solicitado: 'Quedó aceptada.',
      pedidos: 'Quedaron aceptadas.',
      parcial: 'Algunas horas quedaron aceptadas.',
      elegi: 'Elegí un horario.',
      duplicado: 'Ya tenés una solicitud pendiente o aceptada para este turno.',
      ocupado: 'Esa hora ya la tenés.',
      invalido: 'El turno seleccionado no es válido.',
      sin_cuota: 'Falta la cuota de este mes.',
      inactivo: 'La ficha está inactiva.',
      recuperado: 'Quedó para hoy a esa hora.',
      sin_lugar: 'Ese horario ya no tiene lugar.',
      sin_tarde: 'No hay un horario más tarde.',
      ocupada: 'Esa hora ya la tenés.',
      ya_hoy: 'Ese horario de hoy ya fue cambiado.',
      baja_pedida: 'La baja quedó pedida.',
      baja_ya: 'Esa baja ya estaba pedida.',
      sin_aceptada: 'Ese turno no está aceptado.'
    };

    const aviso = Object.hasOwn(avisos, req.query.aviso)
      ? avisos[req.query.aviso]
      : '';

    await paginaHorariosPracticante(req, res, aviso);
  } catch (error) {
    noSePudoLeer(res, error);
  }
});

// Guarda las solicitudes pendientes del practicante de la sesión.
rutas.post('/practicante/horarios', async (req, res) => {
  const ids = idsDePedido(req.body && req.body.id_turno);
  const diaVuelta = diaPedido(req.body && req.body.dia);
  const destino = '/practicante/horarios.html?dia=' + encodeURIComponent(diaVuelta) + '&aviso=';

  if (ids === null) {
    res.redirect(303, destino + 'invalido');
    return;
  }
  if (ids.length === 0) {
    res.redirect(303, destino + 'elegi');
    return;
  }

  const conexion = await base.getConnection();
  try {
    await conexion.beginTransaction();
    const [practicantes] = await conexion.query(
      'SELECT p.id_practicante, p.estado, p.id_entrenador, EXISTS (' +
      'SELECT 1 FROM MOVIMIENTO m WHERE m.id_practicante = p.id_practicante AND m.tipo = \'cobro\' AND m.monto > 0 ' +
      'AND m.fecha >= DATE_FORMAT(CURDATE(), \'%Y-%m-01\') ' +
      'AND m.fecha < DATE_ADD(DATE_FORMAT(CURDATE(), \'%Y-%m-01\'), INTERVAL 1 MONTH)) AS cuota ' +
      'FROM PRACTICANTE p WHERE p.id_usuario = ? FOR UPDATE',
      [req.session.id_usuario]
    );

    if (practicantes.length === 0) {
      await conexion.rollback();
      res.redirect(303, destino + 'invalido');
      return;
    }

    const practicante = practicantes[0];
    if (practicante.estado === 'inactivo') {
      await conexion.rollback();
      res.redirect(303, destino + 'inactivo');
      return;
    }
    if (!practicante.cuota) {
      await conexion.rollback();
      res.redirect(303, destino + 'sin_cuota');
      return;
    }

    const [ocupadas] = await conexion.query(
      'SELECT t.dia, TIME_FORMAT(t.hora, \'%H:%i\') AS hora FROM SOLICITUD s ' +
      'JOIN TURNO t ON t.id_turno = s.id_turno ' +
      'WHERE s.id_practicante = ? AND s.estado IN (\'pendiente\', \'aceptada\', \'baja_pedida\') FOR UPDATE',
      [practicante.id_practicante]
    );
    const tomadas = new Set(ocupadas.map((fila) => fila.dia + '|' + fila.hora));
    let guardadas = 0;
    let falla = '';

    for (const idTurno of ids) {
      const [turnos] = await conexion.query(
        'SELECT id_turno, id_entrenador, dia, TIME_FORMAT(hora, \'%H:%i\') AS hora, cupo FROM TURNO WHERE id_turno = ? FOR UPDATE',
        [idTurno]
      );
      if (turnos.length === 0) {
        if (falla === '') falla = 'invalido';
        continue;
      }

      // Una pendiente, aceptada o baja pedida no se vuelve a pedir. Una rechazada sí.
      const [existentes] = await conexion.query(
        'SELECT id_solicitud FROM SOLICITUD WHERE id_practicante = ? AND id_turno = ? AND estado IN (\'pendiente\', \'aceptada\', \'baja_pedida\')',
        [practicante.id_practicante, idTurno]
      );
      if (existentes.length > 0) {
        if (falla === '') falla = 'duplicado';
        continue;
      }

      // La misma hora con otro entrenador no se puede pedir: no entrena en dos lugares a la vez.
      const clave = turnos[0].dia + '|' + turnos[0].hora;
      if (tomadas.has(clave)) {
        if (falla === '') falla = 'ocupado';
        continue;
      }

      // El turno queda bloqueado: el pedido que llega primero se queda el lugar.
      const [cuenta] = await conexion.query(
        'SELECT COUNT(*) AS aceptadas FROM SOLICITUD WHERE id_turno = ? AND estado IN (\'aceptada\', \'baja_pedida\') FOR UPDATE',
        [idTurno]
      );
      if (Number(cuenta[0].aceptadas) >= Number(turnos[0].cupo)) {
        if (falla === '') falla = 'sin_lugar';
        continue;
      }

      await conexion.query(
        'INSERT INTO SOLICITUD (id_practicante, id_turno, estado) VALUES (?, ?, ?)',
        [practicante.id_practicante, idTurno, 'aceptada']
      );
      // Si todavía no tiene entrenador, queda el del horario que acaba de elegir.
      if (practicante.id_entrenador == null) {
        await conexion.query(
          'UPDATE PRACTICANTE SET id_entrenador = ? WHERE id_practicante = ? AND id_entrenador IS NULL',
          [turnos[0].id_entrenador, practicante.id_practicante]
        );
        practicante.id_entrenador = turnos[0].id_entrenador;
      }
      tomadas.add(clave);
      guardadas += 1;
    }

    await conexion.commit();
    let aviso = 'solicitado';
    if (guardadas === 0) aviso = falla || 'invalido';
    else if (guardadas < ids.length) aviso = 'parcial';
    else if (guardadas > 1) aviso = 'pedidos';
    res.redirect(303, destino + aviso);
  } catch (error) {
    await conexion.rollback();
    noSePudoGuardar(res, error);
  } finally {
    conexion.release();
  }
});

// Pide la baja de un turno aceptado. El entrenador la acepta o la rechaza.
rutas.post('/practicante/horarios/baja', async (req, res) => {
  const idSolicitud = Number(req.body.id_solicitud);
  const diaVuelta = diaPedido(req.body && req.body.dia);
  const destino = '/practicante/horarios.html?dia=' + encodeURIComponent(diaVuelta) + '&aviso=';
  if (!Number.isInteger(idSolicitud) || idSolicitud <= 0) {
    res.redirect(303, destino + 'invalido');
    return;
  }
  if (req.body.confirmar !== 'si') {
    res.redirect(303, '/practicante/horarios.html?dia=' + encodeURIComponent(diaVuelta) + '&confirmar_baja=' + idSolicitud);
    return;
  }
  try {
    const [resultado] = await base.query(
      'UPDATE SOLICITUD s JOIN PRACTICANTE p ON p.id_practicante = s.id_practicante ' +
      'SET s.estado = \'baja_pedida\' WHERE s.id_solicitud = ? AND p.id_usuario = ? AND s.estado = \'aceptada\'',
      [idSolicitud, req.session.id_usuario]
    );
    if (resultado.affectedRows === 0) {
      const [actual] = await base.query(
        'SELECT s.estado FROM SOLICITUD s JOIN PRACTICANTE p ON p.id_practicante = s.id_practicante ' +
        'WHERE s.id_solicitud = ? AND p.id_usuario = ?',
        [idSolicitud, req.session.id_usuario]
      );
      if (actual.length > 0 && actual[0].estado === 'baja_pedida') {
        res.redirect(303, destino + 'baja_ya');
        return;
      }
      res.redirect(303, destino + 'sin_aceptada');
      return;
    }
    res.redirect(303, destino + 'baja_pedida');
  } catch (error) {
    noSePudoGuardar(res, error);
  }
});

// Guarda el cambio de hoy. El horario fijo queda aceptado.
rutas.post('/practicante/recuperacion', async (req, res) => {
  const idTurno = Number(req.body.id_turno);
  const idNuevo = Number(req.body.id_turno_recuperacion);
  const motivo = String(req.body.motivo || '').trim();
  const destino = '/practicante/horarios.html?aviso=';
  if (!Number.isInteger(idTurno) || idTurno <= 0 || !Number.isInteger(idNuevo) || idNuevo <= 0 || motivo === '' || motivo.length > 255) {
    res.redirect(303, destino + 'invalido');
    return;
  }
  const conexion = await base.getConnection();
  try {
    await conexion.beginTransaction();
    const [fijo] = await conexion.query(
      'SELECT s.id_practicante, p.estado, t.id_entrenador, t.dia, t.hora FROM SOLICITUD s ' +
      'JOIN TURNO t ON t.id_turno = s.id_turno JOIN PRACTICANTE p ON p.id_practicante = s.id_practicante ' +
      'WHERE s.id_turno = ? AND s.estado IN (\'aceptada\', \'baja_pedida\') AND p.id_usuario = ? AND t.dia = ? FOR UPDATE',
      [idTurno, req.session.id_usuario, diaDeHoy()]
    );
    if (fijo.length > 0 && fijo[0].estado === 'inactivo') {
      await conexion.rollback();
      res.redirect(303, destino + 'inactivo');
      return;
    }
    if (fijo.length === 0) {
      await conexion.rollback();
      res.redirect(303, destino + 'invalido');
      return;
    }
    const [ya] = await conexion.query(
      'SELECT id_recuperacion FROM RECUPERACION WHERE id_practicante = ? AND id_turno = ? AND fecha = CURDATE()',
      [fijo[0].id_practicante, idTurno]
    );
    if (ya.length > 0) {
      await conexion.rollback();
      res.redirect(303, destino + 'ya_hoy');
      return;
    }
    const [nuevo] = await conexion.query(
      'SELECT id_turno, cupo, hora FROM TURNO WHERE id_turno = ? AND id_entrenador = ? AND dia = ? AND hora > ? FOR UPDATE',
      [idNuevo, fijo[0].id_entrenador, fijo[0].dia, fijo[0].hora]
    );
    if (nuevo.length === 0) {
      await conexion.rollback();
      res.redirect(303, destino + 'sin_tarde');
      return;
    }
    const [cruce] = await conexion.query(
      'SELECT 1 FROM SOLICITUD s JOIN TURNO t ON t.id_turno = s.id_turno ' +
      'WHERE s.id_practicante = ? AND s.estado IN (\'pendiente\', \'aceptada\', \'baja_pedida\') AND t.dia = ? AND t.hora = ? AND s.id_turno <> ?',
      [fijo[0].id_practicante, fijo[0].dia, nuevo[0].hora, idTurno]
    );
    if (cruce.length > 0) {
      await conexion.rollback();
      res.redirect(303, destino + 'ocupada');
      return;
    }
    const [ocupados] = await conexion.query(
      'SELECT (SELECT COUNT(*) FROM SOLICITUD s WHERE s.id_turno = ? AND s.estado IN (\'aceptada\', \'baja_pedida\')) ' +
      '- (SELECT COUNT(*) FROM RECUPERACION r WHERE r.id_turno = ? AND r.fecha = CURDATE()) ' +
      '+ (SELECT COUNT(*) FROM RECUPERACION r WHERE r.id_turno_recuperacion = ? AND r.fecha = CURDATE()) AS n',
      [idNuevo, idNuevo, idNuevo]
    );
    if (Number(ocupados[0].n) >= nuevo[0].cupo) {
      await conexion.rollback();
      res.redirect(303, destino + 'sin_lugar');
      return;
    }
    await conexion.query(
      'INSERT INTO RECUPERACION (id_practicante, id_turno, id_turno_recuperacion, fecha, motivo) VALUES (?, ?, ?, CURDATE(), ?)',
      [fijo[0].id_practicante, idTurno, idNuevo, motivo]
    );
    await conexion.commit();
    res.redirect(303, destino + 'recuperado');
  } catch (error) {
    await conexion.rollback();
    noSePudoGuardar(res, error);
  } finally {
    conexion.release();
  }
});

module.exports = rutas;
