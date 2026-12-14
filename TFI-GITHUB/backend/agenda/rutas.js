// Direcciones de la agenda. Las reglas viven en servicio.js.
const { avisoDeConsulta, guardar, sacar } = require('./servicio');
const { paginaAgenda } = require('./vista');
const { noSePudoGuardar, noSePudoLeer } = require('../comun/errores');

// Rutas GET/POST para guardar o sacar horas de la agenda del entrenador.
function registrarAgenda(app) {
  // Abre la agenda con los turnos del entrenador de la sesión.
  app.get('/entrenador/agenda.html', async (req, res) => {
    try {
      await paginaAgenda(req, res, avisoDeConsulta(req.query.aviso));
    } catch (error) {
      noSePudoLeer(res, error);
    }
  });

  // Guarda las horas marcadas del día. Cada hora queda en su turno.
  app.post('/entrenador/agenda', async (req, res) => {
    try {
      const resultado = await guardar(req.session.id_usuario, req.body || {});
      res.redirect(303, resultado.redirigir);
    } catch (error) {
      noSePudoGuardar(res, error);
    }
  });

  // Saca las horas marcadas del día. Pide confirmación antes de sacarlas.
  app.post('/entrenador/agenda/sacar', async (req, res) => {
    try {
      const resultado = await sacar(req.session.id_usuario, req.body || {});
      res.redirect(303, resultado.redirigir);
    } catch (error) {
      noSePudoGuardar(res, error);
    }
  });
}

module.exports = registrarAgenda;
