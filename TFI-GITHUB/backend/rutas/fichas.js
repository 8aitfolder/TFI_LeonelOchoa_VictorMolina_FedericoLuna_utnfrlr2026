// Fichas: activar o dar de baja, y sacar horas de un entrenador.
const rutas = require('express').Router();
const base = require('../config/base');
const { diaPedido, horasPedidas } = require('../comun/horarios');
const { sacarTurnos } = require('../servicios/agenda');
const { soltarHorariosFijos } = require('../servicios/mantenimiento');
const { paginaFichas } = require('../vistas/fichas');

// Abre las fichas con los datos de practicantes y entrenadores.
rutas.get('/administrador/fichas.html', async (req, res) => {
  try {
    const avisos = {
      baja: 'Quedó inactivo.',
      alta: 'Quedó activo.',
      sacado: 'Quedó sacado.',
      falta: 'Ese horario no está.',
      elegi: 'Elegí al menos una hora.'
    };
    const aviso = Object.hasOwn(avisos, req.query.aviso) ? avisos[req.query.aviso] : '';
    await paginaFichas(req, res, aviso);
  } catch (error) {
    console.error(error);
    res.status(500).send('<p>No se pudo leer la base.</p>');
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
    console.error(error);
    res.status(500).send('<p>No se pudo guardar.</p>');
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
    console.error(error);
    res.status(500).send('<p>No se pudo guardar.</p>');
  }
});

module.exports = rutas;
