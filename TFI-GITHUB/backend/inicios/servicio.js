// Textos de aviso del menú y lectura del id de chat en la consulta.

const AVISOS_ADMINISTRADOR = {
  enviado: 'El mensaje quedó guardado.',
  vacio: 'Falta el mensaje.',
  ajena: 'Ese chat no está.',
  borrada: 'El mensaje quedó borrado.'
};

const AVISOS_ENTRENADOR = {
  guardada: 'El mensaje quedó guardado.',
  falta: 'Falta el mensaje.',
  ajena: 'Ese chat no está.',
  borrada: 'El mensaje quedó borrado.',
  enviado: 'El mensaje quedó guardado.',
  vacio: 'Falta el mensaje.',
  ajeno: 'Ese chat no está.',
  quitado: 'El mensaje quedó borrado.'
};

const AVISOS_PRACTICANTE = {
  enviada: 'El mensaje quedó guardado.',
  invalida: 'El mensaje debe contener entre 1 y 255 caracteres.',
  sin_entrenador: 'No se encontró un entrenador asignado.',
  borrada: 'Quedó borrado.',
  ajena: 'Ese chat no está.',
  enviado: 'El mensaje quedó guardado.',
  vacio: 'Falta el mensaje.'
};

// Pasa el código de aviso del administrador a texto.
function avisoAdministrador(codigo) {
  return Object.hasOwn(AVISOS_ADMINISTRADOR, codigo) ? AVISOS_ADMINISTRADOR[codigo] : '';
}

// Pasa el código de aviso del entrenador a texto.
function avisoEntrenador(codigo) {
  return Object.hasOwn(AVISOS_ENTRENADOR, codigo) ? AVISOS_ENTRENADOR[codigo] : '';
}

// Pasa el código de aviso del practicante a texto.
function avisoPracticante(codigo) {
  return Object.hasOwn(AVISOS_PRACTICANTE, codigo) ? AVISOS_PRACTICANTE[codigo] : '';
}

// Lee el id de chat de la consulta. Si conExtra, también mira ?con=.
function chatDesdeConsulta(query, conExtra) {
  const pedido = conExtra
    ? Number(query.chat) || Number(query.con)
    : Number(query.chat);
  return Number.isInteger(pedido) && pedido > 0 ? pedido : 0;
}

module.exports = {
  avisoAdministrador,
  avisoEntrenador,
  avisoPracticante,
  chatDesdeConsulta
};
