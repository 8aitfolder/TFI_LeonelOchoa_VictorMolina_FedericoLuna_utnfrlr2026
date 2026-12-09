const { entrenadorDeSesion } = require('../comun/entrenador');
const { listarPorEntrenador } = require('./consultas');

// Trae los ejercicios del entrenador de la sesión.
async function ejerciciosDelUsuario(idUsuario) {
  const idEntrenador = await entrenadorDeSesion(idUsuario);
  return listarPorEntrenador(idEntrenador);
}

// Valida nombre y detalle, y deja el alta atada al entrenador logueado.
async function prepararAlta(idUsuario, datos) {
  const nombre = String(datos.nombre || '').trim();
  const detalle = String(datos.detalle || '').trim();
  if (nombre === '' || nombre.length > 80 || detalle === '' || detalle.length > 255) {
    return { aviso: 'Faltan nombre o detalle.' };
  }

  const idEntrenador = await entrenadorDeSesion(idUsuario);
  if (idEntrenador === null) return { aviso: 'Esta sesión no tiene entrenador.' };
  return { ejercicio: { idEntrenador, nombre, detalle } };
}

module.exports = { ejerciciosDelUsuario, prepararAlta };
