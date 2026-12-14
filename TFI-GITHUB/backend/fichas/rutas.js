// Direcciones de fichas. Las reglas viven en servicio.js.
const { noSePudoGuardar, noSePudoLeer } = require('../comun/errores');
const {
  cambiarEstadoCuenta,
  cambiarEstadoPracticante,
  sacarTurnoFicha
} = require('./servicio');
const { paginaFichas } = require('./vista');

const AVISOS = {
  baja: 'Quedó inactivo.',
  alta: 'Quedó activo.',
  propia: 'No se puede dar de baja la cuenta con la que entraste.',
  ultimo: 'Tiene que quedar al menos un administrador activo.',
  falta_cuenta: 'Esa cuenta no está.',
  sacado: 'Quedó sacado.',
  falta: 'Ese horario no está.',
  elegi: 'Elegí al menos una hora.'
};

function avisoDeConsulta(valor) {
  return Object.hasOwn(AVISOS, valor) ? AVISOS[valor] : '';
}

// Rutas GET/POST de estado, cuenta y sacar turno en fichas.
function registrarFichas(app) {
  // Abre las fichas con los datos de practicantes y entrenadores.
  app.get('/administrador/fichas.html', async (req, res) => {
    try {
      await paginaFichas(req, res, avisoDeConsulta(req.query.aviso));
    } catch (error) {
      noSePudoLeer(res, error);
    }
  });

  // Pasa la ficha a activa o inactiva. Al dar de baja, el horario fijo se suelta.
  app.post('/administrador/fichas/estado', async (req, res) => {
    try {
      const resultado = await cambiarEstadoPracticante(req.body || {});
      res.redirect(303, resultado.redirigir);
    } catch (error) {
      noSePudoGuardar(res, error);
    }
  });

  // Deja inactiva o vuelve a activar la cuenta de un entrenador o de un administrador.
  app.post('/administrador/fichas/cuenta', async (req, res) => {
    try {
      const resultado = await cambiarEstadoCuenta(req.body || {}, req.session.id_usuario);
      res.redirect(303, resultado.redirigir);
    } catch (error) {
      noSePudoGuardar(res, error);
    }
  });

  // Quita horas de la agenda de un entrenador. Pide confirmación.
  app.post('/administrador/fichas/turno', async (req, res) => {
    try {
      const resultado = await sacarTurnoFicha(req.body || {});
      res.redirect(303, resultado.redirigir);
    } catch (error) {
      noSePudoGuardar(res, error);
    }
  });
}

module.exports = registrarFichas;
