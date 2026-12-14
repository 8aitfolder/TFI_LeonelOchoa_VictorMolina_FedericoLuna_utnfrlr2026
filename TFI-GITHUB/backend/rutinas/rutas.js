// Direcciones de rutina. Las reglas viven en servicio.js.
const { noSePudoGuardar, noSePudoLeer } = require('../comun/errores');
const {
  agregarEjercicio,
  crearRutina,
  moverEjercicio,
  sacarEjercicio
} = require('./servicio');
const { paginaRutina, paginaRutinaPracticante } = require('./vista');

const AVISOS = {
  creada: 'Quedó guardada.',
  agregado: 'Quedó agregado.',
  movido: 'Quedó movido.',
  eliminado: 'Quedó afuera.',
  primero: 'Ya está primero.',
  ultimo: 'Ya está último.'
};

function avisoDeConsulta(valor) {
  return Object.hasOwn(AVISOS, valor) ? AVISOS[valor] : '';
}

// Muestra de nuevo la página o redirige según el resultado del servicio.
async function aplicarResultado(req, res, resultado) {
  if (resultado.redirigir) {
    res.redirect(303, resultado.redirigir);
    return;
  }
  await paginaRutina(req, res, resultado.aviso || '');
}

// Rutas GET/POST de rutinas del entrenador y del practicante.
function registrarRutinas(app) {
  // Abre las rutinas del entrenador de la sesión.
  app.get('/entrenador/rutina.html', async (req, res) => {
    try {
      await paginaRutina(req, res, avisoDeConsulta(req.query.aviso));
    } catch (error) {
      noSePudoLeer(res, error);
    }
  });

  // Abre las rutinas asignadas al practicante de la sesión.
  app.get('/practicante/rutina.html', async (req, res) => {
    try {
      await paginaRutinaPracticante(req, res);
    } catch (error) {
      noSePudoLeer(res, error);
    }
  });

  // Crea la rutina sin practicante. Los consejos se guardan solo si el tick vino marcado.
  app.post('/entrenador/rutina', async (req, res) => {
    try {
      const resultado = await crearRutina(req.session.id_usuario, req.body || {});
      await aplicarResultado(req, res, resultado);
    } catch (error) {
      noSePudoGuardar(res, error);
    }
  });

  // Agrega un ejercicio de este entrenador a una rutina suya.
  app.post('/entrenador/rutina/ejercicio', async (req, res) => {
    try {
      const resultado = await agregarEjercicio(req.session.id_usuario, req.body || {});
      await aplicarResultado(req, res, resultado);
    } catch (error) {
      noSePudoGuardar(res, error);
    }
  });

  // Sube el ejercicio un lugar en el orden de la rutina.
  app.post('/entrenador/rutina/ejercicio/subir', async (req, res) => {
    try {
      const resultado = await moverEjercicio(req.session.id_usuario, req.body || {}, 'subir');
      await aplicarResultado(req, res, resultado);
    } catch (error) {
      noSePudoGuardar(res, error);
    }
  });

  // Baja el ejercicio un lugar en el orden de la rutina.
  app.post('/entrenador/rutina/ejercicio/bajar', async (req, res) => {
    try {
      const resultado = await moverEjercicio(req.session.id_usuario, req.body || {}, 'bajar');
      await aplicarResultado(req, res, resultado);
    } catch (error) {
      noSePudoGuardar(res, error);
    }
  });

  // Saca el ejercicio de la rutina. No borra el ejercicio ni la rutina.
  app.post('/entrenador/rutina/ejercicio/sacar', async (req, res) => {
    try {
      const resultado = await sacarEjercicio(req.session.id_usuario, req.body || {});
      await aplicarResultado(req, res, resultado);
    } catch (error) {
      noSePudoGuardar(res, error);
    }
  });
}

module.exports = registrarRutinas;
