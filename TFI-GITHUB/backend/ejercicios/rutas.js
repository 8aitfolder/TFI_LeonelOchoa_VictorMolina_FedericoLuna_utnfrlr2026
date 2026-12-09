const { ejerciciosDelUsuario, prepararAlta } = require('./servicio');
const { insertarEjercicio } = require('./consultas');
const { renderizarEjercicios } = require('./vista');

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
      console.error(error);
      res.status(500).send('<p>No se pudo leer la base.</p>');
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
      console.error(error);
      res.status(500).send('<p>No se pudo guardar.</p>');
    }
  });
}

module.exports = registrarEjercicios;
