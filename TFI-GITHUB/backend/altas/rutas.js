// Direcciones de alta de administrador, entrenador y practicante.
const { noSePudoGuardar, noSePudoLeer } = require('../comun/errores');
const { guardarAlta } = require('./servicio');
const { paginaAlta } = require('./vista');

const AVISOS = {
  guardado: 'Quedó guardado.',
  falta: 'Faltan nombre, correo o contraseña.',
  tipo: 'Elegí el tipo.',
  estado: 'El estado tiene que ser activo o inactivo.',
  entrenador: 'Elegí un entrenador.',
  sin_entrenador: 'Ese entrenador no está.',
  correo: 'Ese correo ya está usado.',
  sin_lista: 'No hay entrenadores para elegir.'
};

function avisoDeConsulta(valor) {
  return Object.hasOwn(AVISOS, valor) ? AVISOS[valor] : '';
}

function rolDeConsulta(valor) {
  return ['administrador', 'entrenador', 'practicante'].includes(String(valor || ''))
    ? valor
    : '';
}

// Recibe el formulario y redirige según el resultado del servicio.
async function recibirAlta(req, res) {
  const resultado = await guardarAlta(req.body || {});
  if (resultado.error) {
    noSePudoGuardar(res, resultado.error);
    return;
  }
  res.redirect(303, resultado.redirect);
}

// Rutas GET/POST del alta unificado y de las URLs viejas.
function registrarAltas(app) {
  // Abre el alta unificado. Las pantallas viejas vuelven acá.
  app.get('/administrador/alta.html', async (req, res) => {
    try {
      await paginaAlta(res, avisoDeConsulta(req.query.aviso), rolDeConsulta(req.query.rol));
    } catch (error) {
      noSePudoLeer(res, error);
    }
  });

  app.get('/administrador/alta-administrador.html', (req, res) => {
    res.redirect(303, '/administrador/alta.html?rol=administrador');
  });

  app.get('/administrador/alta-entrenador.html', (req, res) => {
    res.redirect(303, '/administrador/alta.html?rol=entrenador');
  });

  app.get('/administrador/alta-practicante.html', (req, res) => {
    res.redirect(303, '/administrador/alta.html?rol=practicante');
  });

  // Crea administrador, entrenador o practicante según el tipo elegido.
  app.post('/administrador/alta', async (req, res) => {
    await recibirAlta(req, res);
  });

  // Las rutas viejas de alta siguen y fijan el tipo.
  app.post('/administrador/alta-administrador', async (req, res) => {
    req.body.rol = 'administrador';
    await recibirAlta(req, res);
  });

  app.post('/administrador/alta-entrenador', async (req, res) => {
    req.body.rol = 'entrenador';
    await recibirAlta(req, res);
  });

  app.post('/administrador/alta-practicante', async (req, res) => {
    req.body.rol = 'practicante';
    await recibirAlta(req, res);
  });
}

module.exports = registrarAltas;
