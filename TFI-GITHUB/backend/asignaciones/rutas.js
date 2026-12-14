// Direcciones de asignación. Las reglas viven en servicio.js.
const { asignar, sacar } = require('./servicio');
const { paginaAsignacion } = require('./vista');
const { noSePudoGuardar, noSePudoLeer } = require('../comun/errores');

const AVISOS = {
  sacada: 'Quedó sacada.'
};

function avisoDeConsulta(valor) {
  return Object.hasOwn(AVISOS, valor) ? AVISOS[valor] : '';
}

// Rutas GET/POST para unir o sacar una rutina de un practicante a cargo.
function registrarAsignaciones(app) {
  // Abre la asignación con las rutinas y los practicantes de la sesión.
  app.get('/entrenador/asignacion.html', async (req, res) => {
    try {
      await paginaAsignacion(req, res, avisoDeConsulta(req.query.aviso));
    } catch (error) {
      noSePudoLeer(res, error);
    }
  });

  // Asigna una rutina de este entrenador a un practicante a su cargo.
  app.post('/entrenador/asignacion', async (req, res) => {
    try {
      const resultado = await asignar(req.session.id_usuario, req.body || {});
      await paginaAsignacion(req, res, resultado.aviso);
    } catch (error) {
      noSePudoGuardar(res, error);
    }
  });

  // Saca la rutina de un practicante. No anota el entrenamiento: eso queda al terminar la hora.
  app.post('/entrenador/asignacion/sacar', async (req, res) => {
    try {
      const resultado = await sacar(req.session.id_usuario, req.body || {});
      if (resultado.redirigir) {
        res.redirect(303, resultado.redirigir);
        return;
      }
      await paginaAsignacion(req, res, resultado.aviso);
    } catch (error) {
      noSePudoGuardar(res, error);
    }
  });
}

module.exports = registrarAsignaciones;
