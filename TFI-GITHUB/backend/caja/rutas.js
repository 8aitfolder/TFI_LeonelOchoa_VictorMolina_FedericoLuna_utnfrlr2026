// Direcciones de cobro, pago y mes. Las reglas viven en servicio.js.
const rutas = require('express').Router();
const { mesDeHoy, periodoMes } = require('../comun/fechas');
const { noSePudoGuardar, noSePudoLeer } = require('../comun/errores');
const { datosDeCaja, guardarCuota, guardarMovimiento, prepararMovimiento } = require('./servicio');
const { renderizarCaja } = require('./vista');

const AVISOS = {
  guardado: 'Quedó guardado.',
  cuota: 'Quedó guardado.',
  practicante: 'Elegí un practicante.',
  fecha: 'La fecha no es válida.',
  concepto: 'El concepto es obligatorio y llega hasta 160 caracteres.',
  metodo: 'Elegí un método.',
  monto: 'El monto tiene que ser mayor que 0.',
  falta: 'Ese practicante no está.',
  lista: 'No hay practicantes para elegir.',
  mes: 'El mes no es válido.'
};

function avisoDeConsulta(valor) {
  return Object.hasOwn(AVISOS, valor) ? AVISOS[valor] : '';
}

function destinoGuardado(aviso, tipo) {
  const ancla = tipo === 'pago' ? '#pago' : '#cobro';
  return '/administrador/caja.html?aviso=' + encodeURIComponent(aviso) + ancla;
}

// Abre la caja: cobro, pago o resultado del mes.
async function mostrarCaja(res, aviso, mesPedido) {
  const datos = await datosDeCaja(mesPedido, mesDeHoy, periodoMes);
  res.send(renderizarCaja({ ...datos, aviso }));
}

function registrarCaja(app) {
  app.get('/administrador/caja.html', async (req, res) => {
    try {
      await mostrarCaja(
        res,
        avisoDeConsulta(req.query.aviso),
        req.query.mes ? String(req.query.mes) : ''
      );
    } catch (error) {
      noSePudoLeer(res, error);
    }
  });

  app.get('/administrador/cobro.html', (req, res) => {
    res.redirect(303, '/administrador/caja.html#cobro');
  });

  app.get('/administrador/pago.html', (req, res) => {
    res.redirect(303, '/administrador/caja.html#pago');
  });

  app.get('/administrador/mes.html', (req, res) => {
    let destino = '/administrador/caja.html';
    if (req.query.mes) destino += '?mes=' + encodeURIComponent(String(req.query.mes));
    res.redirect(303, destino + '#mes');
  });

  app.get('/administrador/mes', (req, res) => {
    let destino = '/administrador/caja.html';
    if (req.query.mes) destino += '?mes=' + encodeURIComponent(String(req.query.mes));
    res.redirect(303, destino + '#mes');
  });

  async function recibirMovimiento(req, res) {
    const preparado = prepararMovimiento(req.session.id_usuario, req.body);
    if (preparado.aviso) {
      res.redirect(303, destinoGuardado(preparado.aviso, preparado.tipo));
      return;
    }
    try {
      const aviso = await guardarMovimiento(preparado);
      res.redirect(303, destinoGuardado(aviso, preparado.tipo));
    } catch (error) {
      noSePudoGuardar(res, error);
    }
  }

  // Guarda el valor de la cuota del gimnasio.
  app.post('/administrador/cuota', async (req, res) => {
    try {
      const aviso = await guardarCuota(req.body || {});
      res.redirect(303, '/administrador/caja.html?aviso=' + encodeURIComponent(aviso) + '#cuota');
    } catch (error) {
      noSePudoGuardar(res, error);
    }
  });

  app.post('/administrador/caja', async (req, res) => {
    await recibirMovimiento(req, res);
  });

  app.post('/administrador/cobro', async (req, res) => {
    req.body.tipo = 'cobro';
    await recibirMovimiento(req, res);
  });

  app.post('/administrador/pago', async (req, res) => {
    req.body.tipo = 'pago';
    await recibirMovimiento(req, res);
  });
}

module.exports = registrarCaja;
