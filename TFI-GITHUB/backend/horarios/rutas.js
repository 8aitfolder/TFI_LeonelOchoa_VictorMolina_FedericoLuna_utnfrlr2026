// Direcciones de horarios, baja y recuperación. Las reglas viven en servicio.js.
const { noSePudoGuardar, noSePudoLeer } = require('../comun/errores');
const { guardarRecuperacion, pedirBaja, pedirHorarios } = require('./servicio');
const { paginaHorariosPracticante } = require('./vista');

const AVISOS = {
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

function avisoDeConsulta(valor) {
  return Object.hasOwn(AVISOS, valor) ? AVISOS[valor] : '';
}

// Rutas GET/POST de horarios del practicante.
function registrarHorarios(app) {
  // Abre los horarios y pedidos del practicante de la sesión.
  app.get('/practicante/horarios.html', async (req, res) => {
    try {
      await paginaHorariosPracticante(req, res, avisoDeConsulta(req.query.aviso));
    } catch (error) {
      noSePudoLeer(res, error);
    }
  });

  // Guarda las solicitudes aceptadas del practicante de la sesión.
  app.post('/practicante/horarios', async (req, res) => {
    try {
      const resultado = await pedirHorarios(req.session.id_usuario, req.body || {});
      res.redirect(303, resultado.redirigir);
    } catch (error) {
      noSePudoGuardar(res, error);
    }
  });

  // Pide la baja de un turno aceptado. El entrenador la acepta o la rechaza.
  app.post('/practicante/horarios/baja', async (req, res) => {
    try {
      const resultado = await pedirBaja(req.session.id_usuario, req.body || {});
      res.redirect(303, resultado.redirigir);
    } catch (error) {
      noSePudoGuardar(res, error);
    }
  });

  // Guarda el cambio de hoy. El horario fijo queda aceptado.
  app.post('/practicante/recuperacion', async (req, res) => {
    try {
      const resultado = await guardarRecuperacion(req.session.id_usuario, req.body || {});
      res.redirect(303, resultado.redirigir);
    } catch (error) {
      noSePudoGuardar(res, error);
    }
  });
}

module.exports = registrarHorarios;
