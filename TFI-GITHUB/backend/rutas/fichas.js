// Fichas: activar o dar de baja, y sacar horas de un entrenador.
const rutas = require('express').Router();
const base = require('../config/base');
const { diaPedido, horasPedidas } = require('../comun/horarios');
const { sacarTurnos } = require('../servicios/agenda');
const { soltarHorariosFijos } = require('../servicios/mantenimiento');
const { paginaFichas } = require('../vistas/fichas');
const { noSePudoGuardar, noSePudoLeer } = require('../comun/errores');

// Abre las fichas con los datos de practicantes y entrenadores.
rutas.get('/administrador/fichas.html', async (req, res) => {
  try {
    const avisos = {
      baja: 'Quedó inactivo.',
      alta: 'Quedó activo.',
      propia: 'No se puede dar de baja la cuenta con la que entraste.',
      ultimo: 'Tiene que quedar al menos un administrador activo.',
      falta_cuenta: 'Esa cuenta no está.',
      sacado: 'Quedó sacado.',
      falta: 'Ese horario no está.',
      elegi: 'Elegí al menos una hora.'
    };
    const aviso = Object.hasOwn(avisos, req.query.aviso) ? avisos[req.query.aviso] : '';
    await paginaFichas(req, res, aviso);
  } catch (error) {
    noSePudoLeer(res, error);
  }
});

// Pasa la ficha a activa o inactiva. Al dar de baja, el horario fijo se suelta.
rutas.post('/administrador/fichas/estado', async (req, res) => {
  const idPracticante = Number(req.body.id_practicante);
  const estado = String(req.body.estado || '');
  const destino = '/administrador/fichas.html?ver=practicantes&aviso=';
  if (!Number.isInteger(idPracticante) || idPracticante <= 0 || (estado !== 'activo' && estado !== 'inactivo')) {
    res.redirect(303, '/administrador/fichas.html?ver=practicantes');
    return;
  }
  try {
    const [resultado] = await base.query(
      'UPDATE PRACTICANTE SET estado = ? WHERE id_practicante = ?',
      [estado, idPracticante]
    );
    if (resultado.affectedRows === 0) {
      res.redirect(303, '/administrador/fichas.html?ver=practicantes');
      return;
    }
    await soltarHorariosFijos();
    res.redirect(303, destino + (estado === 'inactivo' ? 'baja' : 'alta'));
  } catch (error) {
    noSePudoGuardar(res, error);
  }
});

// Deja inactiva o vuelve a activar la cuenta de un entrenador o de un administrador. No borra la fila.
rutas.post('/administrador/fichas/cuenta', async (req, res) => {
  const idUsuario = Number(req.body.id_usuario);
  const estado = String(req.body.estado || '');
  const ver = String(req.body.ver || '') === 'administradores' ? 'administradores' : 'entrenadores';
  const destino = '/administrador/fichas.html?ver=' + ver + '&aviso=';
  if (!Number.isInteger(idUsuario) || idUsuario <= 0 || (estado !== 'activo' && estado !== 'inactivo')) {
    res.redirect(303, '/administrador/fichas.html?ver=' + ver);
    return;
  }
  try {
    const [filas] = await base.query(
      'SELECT id_usuario, rol, estado FROM USUARIO WHERE id_usuario = ?',
      [idUsuario]
    );
    if (filas.length === 0 || (filas[0].rol !== 'entrenador' && filas[0].rol !== 'administrador')) {
      res.redirect(303, destino + 'falta_cuenta');
      return;
    }
    if (estado === 'inactivo' && idUsuario === Number(req.session.id_usuario)) {
      res.redirect(303, destino + 'propia');
      return;
    }
    if (estado === 'inactivo' && filas[0].rol === 'administrador' && filas[0].estado === 'activo') {
      const [cuenta] = await base.query(
        "SELECT COUNT(*) AS n FROM USUARIO WHERE rol = 'administrador' AND estado = 'activo'"
      );
      if (Number(cuenta[0].n) <= 1) {
        res.redirect(303, destino + 'ultimo');
        return;
      }
    }
    await base.query(
      'UPDATE USUARIO SET estado = ? WHERE id_usuario = ?',
      [estado, idUsuario]
    );
    res.redirect(303, destino + (estado === 'inactivo' ? 'baja' : 'alta'));
  } catch (error) {
    noSePudoGuardar(res, error);
  }
});

// Quita horas de la agenda de un entrenador. Pide confirmación.
rutas.post('/administrador/fichas/turno', async (req, res) => {
  const idEntrenador = Number(req.body.id_entrenador);
  const dia = diaPedido(req.body.dia);
  const horas = horasPedidas(req.body.sacar_hora);
  const baseDestino = '/administrador/fichas.html?ver=entrenadores&id_entrenador=' +
    encodeURIComponent(String(idEntrenador)) + '&dia=' + encodeURIComponent(dia);
  if (!Number.isInteger(idEntrenador) || idEntrenador <= 0 || !horas || horas.length === 0) {
    res.redirect(303, baseDestino + '&aviso=elegi');
    return;
  }
  if (req.body.confirmar !== 'si') {
    let consulta = baseDestino + '&sacar=1';
    for (const hora of horas) consulta += '&sacar_hora=' + encodeURIComponent(hora);
    res.redirect(303, consulta + '#confirmar-sacar');
    return;
  }
  try {
    const [entrenadores] = await base.query(
      'SELECT id_entrenador FROM ENTRENADOR WHERE id_entrenador = ?',
      [idEntrenador]
    );
    if (entrenadores.length === 0) {
      res.redirect(303, '/administrador/fichas.html?ver=entrenadores');
      return;
    }
    const sacados = await sacarTurnos(idEntrenador, dia, horas);
    res.redirect(303, baseDestino + '&aviso=' + (sacados === 0 ? 'falta' : 'sacado'));
  } catch (error) {
    noSePudoGuardar(res, error);
  }
});

module.exports = rutas;
