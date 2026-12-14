// Menú de cada rol: abre el tablero con los datos de ese usuario.
const { noSePudoLeer } = require('../comun/errores');
const {
  avisoAdministrador,
  avisoEntrenador,
  avisoPracticante,
  chatDesdeConsulta
} = require('./servicio');
const {
  paginaMenuAdministrador,
  paginaMenuEntrenador,
  paginaMenuPracticante
} = require('./vista');

// Rutas GET de los tres inicios.
function registrarInicios(app) {
  // Abre el inicio del administrador con la cuota, el mes, las clases y la conversación.
  app.get('/administrador/menu.html', async (req, res) => {
    try {
      const aviso = avisoAdministrador(req.query.aviso);
      const chat = chatDesdeConsulta(req.query, false);
      await paginaMenuAdministrador(req, res, aviso, chat);
    } catch (error) {
      noSePudoLeer(res, error);
    }
  });

  // Abre el inicio del entrenador con las clases de hoy, los pedidos y la conversación.
  app.get('/entrenador/menu.html', async (req, res) => {
    try {
      const aviso = avisoEntrenador(req.query.aviso);
      const chat = chatDesdeConsulta(req.query, true);
      await paginaMenuEntrenador(req, res, aviso, chat);
    } catch (error) {
      noSePudoLeer(res, error);
    }
  });

  // Abre el inicio del practicante con la cuota, los turnos, la rutina y la conversación.
  app.get('/practicante/menu.html', async (req, res) => {
    try {
      const aviso = avisoPracticante(req.query.aviso);
      const chat = chatDesdeConsulta(req.query, false);
      await paginaMenuPracticante(req, res, aviso, chat);
    } catch (error) {
      noSePudoLeer(res, error);
    }
  });
}

module.exports = registrarInicios;
