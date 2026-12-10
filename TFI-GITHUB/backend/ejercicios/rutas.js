const { ejerciciosDelUsuario, prepararAlta } = require('./servicio');
const { insertarEjercicio } = require('./consultas');
const { renderizarEjercicios } = require('./vista');
const { noSePudoGuardar, noSePudoLeer } = require('../comun/errores');

// Muestra de nuevo la página de ejercicios con el aviso (no redirige).
async function mostrarEjercicios(req, res, aviso) {
  const ejercicios = await ejerciciosDelUsuario(req.session.id_usuario);
  res.send(renderizarEjercicios(ejercicios, aviso));
}

// Rutas GET/POST de ejercicios del entrenador.
function registrarEjercicios(app) {
  // Lista solo los ejercicios de este entrenador.
  app.get('/entrenador/ejercicios.html', async (req, res) => {
    try {
      await mostrarEjercicios(req, res, '');
    } catch (error) {
      noSePudoLeer(res, error);
    }
  });

  // Si faltan datos, deja el aviso; si guardó, muestra el ejercicio nuevo.
  app.post('/entrenador/ejercicios', async (req, res) => {
    const { ejercicio, aviso } = await prepararAlta(req.session.id_usuario, req.body);
    if (aviso) {
      await mostrarEjercicios(req, res, aviso);
      return;
    }
    try {
      await insertarEjercicio(ejercicio);
      await mostrarEjercicios(req, res, 'Quedó guardado.');
    } catch (error) {
      noSePudoGuardar(res, error);
    }
  });
}

module.exports = registrarEjercicios;
