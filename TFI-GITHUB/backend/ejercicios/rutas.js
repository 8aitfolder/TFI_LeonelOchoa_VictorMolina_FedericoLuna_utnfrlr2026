const { ejerciciosDelUsuario, prepararAlta } = require('./servicio');
const { insertarEjercicio } = require('./consultas');
const { renderizarEjercicios } = require('./vista');

// Responde con la lista actual y el aviso correspondiente, sin redirigir.
async function mostrarEjercicios(req, res, aviso) {
  const ejercicios = await ejerciciosDelUsuario(req.session.id_usuario);
  res.send(renderizarEjercicios(ejercicios, aviso));
}

// Registra la consulta y el alta de ejercicios en la aplicación del gimnasio.
function registrarEjercicios(app) {
  // Abre el formulario con la lista de ejercicios del entrenador de la sesión.
  app.get('/entrenador/ejercicios.html', async (req, res) => {
    try {
      await mostrarEjercicios(req, res, '');
    } catch (error) {
      console.error(error);
      res.status(500).send('<p>No se pudo leer la base.</p>');
    }
  });

  // Devuelve el formulario con el motivo del rechazo o con el alta ya visible.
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
