// Menú de cada rol: abre el tablero con los datos de ese usuario.
const rutas = require('express').Router();
const { paginaMenuAdministrador } = require('../vistas/inicioAdministrador');
const { paginaMenuEntrenador } = require('../vistas/inicioEntrenador');
const { paginaMenuPracticante } = require('../vistas/inicioPracticante');

// Abre el inicio del administrador con la cuota, el mes, las clases y la conversación.
rutas.get('/administrador/menu.html', async (req, res) => {
  try {
    const avisos = {
      enviado: 'El mensaje quedó guardado.',
      vacio: 'Falta el mensaje.',
      ajena: 'Ese chat no está.',
      borrada: 'El mensaje quedó borrado.'
    };
    const aviso = Object.hasOwn(avisos, req.query.aviso) ? avisos[req.query.aviso] : '';
    const pedido = Number(req.query.chat);
    const chat = Number.isInteger(pedido) && pedido > 0 ? pedido : 0;
    await paginaMenuAdministrador(req, res, aviso, chat);
  } catch (error) {
    console.error(error);
    res.status(500).send('<p>No se pudo leer la base.</p>');
  }
});

// Abre el inicio del entrenador con las clases de hoy, los pedidos y la conversación.
rutas.get('/entrenador/menu.html', async (req, res) => {
  try {
    const avisos = {
      guardada: 'El mensaje quedó guardado.',
      falta: 'Falta el mensaje.',
      ajena: 'Ese chat no está.',
      borrada: 'El mensaje quedó borrado.',
      enviado: 'El mensaje quedó guardado.',
      vacio: 'Falta el mensaje.',
      ajeno: 'Ese chat no está.',
      quitado: 'El mensaje quedó borrado.'
    };
    const aviso = Object.hasOwn(avisos, req.query.aviso) ? avisos[req.query.aviso] : '';
    const pedido = Number(req.query.chat) || Number(req.query.con);
    const chat = Number.isInteger(pedido) && pedido > 0 ? pedido : 0;
    await paginaMenuEntrenador(req, res, aviso, chat);
  } catch (error) {
    console.error(error);
    res.status(500).send('<p>No se pudo leer la base.</p>');
  }
});

// Abre el inicio del practicante con la cuota, los turnos, la rutina y la conversación.
rutas.get('/practicante/menu.html', async (req, res) => {
  try {
    const avisos = {
      enviada: 'El mensaje quedó guardado.',
      invalida: 'El mensaje debe contener entre 1 y 255 caracteres.',
      sin_entrenador: 'No se encontró un entrenador asignado.',
      borrada: 'Quedó borrado.',
      ajena: 'Ese chat no está.',
      enviado: 'El mensaje quedó guardado.',
      vacio: 'Falta el mensaje.'
    };
    const aviso = Object.hasOwn(avisos, req.query.aviso) ? avisos[req.query.aviso] : '';
    const pedido = Number(req.query.chat);
    const chat = Number.isInteger(pedido) && pedido > 0 ? pedido : 0;
    await paginaMenuPracticante(req, res, aviso, chat);
  } catch (error) {
    console.error(error);
    res.status(500).send('<p>No se pudo leer la base.</p>');
  }
});

module.exports = rutas;
