// Guardar o sacar horas de la agenda del entrenador.
const rutas = require('express').Router();
const base = require('../config/base');
const { entrenadorDeSesion } = require('../comun/entrenador');
const { diaPedido, horasPedidas } = require('../comun/horarios');
const { sacarTurnos } = require('../servicios/agenda');
const { paginaAgenda } = require('../vistas/agenda');

// Abre la agenda con los turnos del entrenador de la sesión.
rutas.get('/entrenador/agenda.html', async (req, res) => {
  try {
    const avisos = {
      sacado: 'Quedó sacado.',
      falta: 'Ese horario no está.',
      guardado: 'Quedó guardado.',
      parcial: 'Quedó guardado. Algunas horas ya estaban.',
      duplicado: 'Esas horas ya están en tu agenda.',
      elegi: 'Elegí al menos una hora.',
      invalido: 'Faltan día, horario, cupo o tipo.'
    };
    const aviso = Object.hasOwn(avisos, req.query.aviso) ? avisos[req.query.aviso] : '';
    await paginaAgenda(req, res, aviso);
  } catch (error) {
    console.error(error);
    res.status(500).send('<p>No se pudo leer la base.</p>');
  }
});

// Guarda las horas marcadas del día. Cada hora queda en su turno.
// Otro entrenador puede guardar las mismas horas.
rutas.post('/entrenador/agenda', async (req, res) => {
  const dia = diaPedido(req.body.dia);
  const cupo = Number(req.body.cupo);
  const tipo = String(req.body.tipo || '');
  const horas = horasPedidas(req.body.hora);
  const destino = '/entrenador/agenda.html?dia=' + encodeURIComponent(dia) + '&aviso=';
  if (!horas || horas.length === 0) {
    res.redirect(303, destino + 'elegi');
    return;
  }
  if (!Number.isInteger(cupo) || cupo < 1 || (tipo !== 'libre' && tipo !== 'con entrenador')) {
    res.redirect(303, destino + 'invalido');
    return;
  }
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  if (idEntrenador === null) {
    res.redirect(303, destino + 'invalido');
    return;
  }
  const conexion = await base.getConnection();
  try {
    await conexion.beginTransaction();
    const marcas = horas.map(() => '?').join(', ');
    const [existentes] = await conexion.query(
      'SELECT TIME_FORMAT(hora, \'%H:%i\') AS hora FROM TURNO WHERE id_entrenador = ? AND dia = ? AND TIME_FORMAT(hora, \'%H:%i\') IN (' + marcas + ') FOR UPDATE',
      [idEntrenador, dia, ...horas]
    );
    const ya = new Set(existentes.map((fila) => fila.hora));
    for (const hora of horas) {
      if (ya.has(hora)) continue;
      await conexion.query(
        'INSERT INTO TURNO (id_entrenador, dia, hora, cupo, tipo) VALUES (?, ?, ?, ?, ?)',
        [idEntrenador, dia, hora, cupo, tipo]
      );
    }
    await conexion.commit();
    const nuevas = horas.length - ya.size;
    const aviso = nuevas === 0 ? 'duplicado' : (ya.size === 0 ? 'guardado' : 'parcial');
    res.redirect(303, destino + aviso);
  } catch (error) {
    await conexion.rollback();
    console.error(error);
    res.status(500).send('<p>No se pudo guardar.</p>');
  } finally {
    conexion.release();
  }
});

// Saca las horas marcadas del día. Pide confirmación antes de sacarlas.
rutas.post('/entrenador/agenda/sacar', async (req, res) => {
  const dia = diaPedido(req.body.dia);
  const horas = horasPedidas(req.body.sacar_hora);
  const destino = '/entrenador/agenda.html?dia=' + encodeURIComponent(dia) + '&aviso=';
  if (!horas || horas.length === 0) {
    res.redirect(303, destino + 'elegi');
    return;
  }
  if (req.body.confirmar !== 'si') {
    let consulta = '/entrenador/agenda.html?sacar=1&dia=' + encodeURIComponent(dia);
    for (const hora of horas) consulta += '&sacar_hora=' + encodeURIComponent(hora);
    res.redirect(303, consulta + '#confirmar-sacar');
    return;
  }
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  if (idEntrenador === null) {
    res.redirect(303, destino + 'invalido');
    return;
  }
  try {
    const sacados = await sacarTurnos(idEntrenador, dia, horas);
    res.redirect(303, destino + (sacados === 0 ? 'falta' : 'sacado'));
  } catch (error) {
    console.error(error);
    res.status(500).send('<p>No se pudo guardar.</p>');
  }
});

module.exports = rutas;
