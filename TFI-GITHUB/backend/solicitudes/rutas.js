// Direcciones de pedidos y bajas. Las reglas viven en servicio.js.
const { noSePudoGuardar, noSePudoLeer } = require('../comun/errores');
const {
  aceptar,
  aceptarBaja,
  darBaja,
  rechazar,
  rechazarBaja
} = require('./servicio');
const { paginaSolicitudes } = require('./vista');

const AVISOS = {
  aceptada: 'Quedó aceptada.',
  rechazada: 'Quedó rechazada.',
  baja_ok: 'Quedó la baja.',
  baja_no: 'La baja no se hizo. Sigue en la clase.',
  dada_baja: 'Quedó fuera de la clase.',
  lleno: 'No hay lugar. El pedido no cambió.',
  ocupada: 'Esa hora ya la tiene.',
  ya: 'Ese pedido ya estaba en ese estado.',
  ajena: 'Ese pedido no es de este entrenador.',
  sin_cuota: 'Falta la cuota de este mes.',
  inactivo: 'La ficha está inactiva.'
};

function avisoDeConsulta(valor) {
  return Object.hasOwn(AVISOS, valor) ? AVISOS[valor] : '';
}

// Rutas GET/POST de pedidos, bajas y clase del entrenador.
function registrarSolicitudes(app) {
  // Abre los pedidos de los turnos del entrenador de la sesión.
  app.get('/entrenador/solicitudes.html', async (req, res) => {
    try {
      await paginaSolicitudes(req, res, avisoDeConsulta(req.query.aviso));
    } catch (error) {
      noSePudoLeer(res, error);
    }
  });

  app.post('/entrenador/solicitudes/aceptar', async (req, res) => {
    try {
      const resultado = await aceptar(req.session.id_usuario, req.body || {});
      res.redirect(303, resultado.redirigir);
    } catch (error) {
      noSePudoGuardar(res, error);
    }
  });

  app.post('/entrenador/solicitudes/rechazar', async (req, res) => {
    try {
      const resultado = await rechazar(req.session.id_usuario, req.body || {});
      res.redirect(303, resultado.redirigir);
    } catch (error) {
      noSePudoGuardar(res, error);
    }
  });

  app.post('/entrenador/solicitudes/aceptar-baja', async (req, res) => {
    try {
      const resultado = await aceptarBaja(req.session.id_usuario, req.body || {});
      res.redirect(303, resultado.redirigir);
    } catch (error) {
      noSePudoGuardar(res, error);
    }
  });

  app.post('/entrenador/solicitudes/rechazar-baja', async (req, res) => {
    try {
      const resultado = await rechazarBaja(req.session.id_usuario, req.body || {});
      res.redirect(303, resultado.redirigir);
    } catch (error) {
      noSePudoGuardar(res, error);
    }
  });

  app.post('/entrenador/solicitudes/dar-baja', async (req, res) => {
    try {
      const resultado = await darBaja(req.session.id_usuario, req.body || {});
      res.redirect(303, resultado.redirigir);
    } catch (error) {
      noSePudoGuardar(res, error);
    }
  });
}

module.exports = registrarSolicitudes;
