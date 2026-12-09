const { entrenadorDeSesion } = require('../comun/entrenador');
const { listarPorEntrenador } = require('./consultas');

// Busca el entrenador del usuario cada vez que se vuelve a mostrar su lista.
async function ejerciciosDelUsuario(idUsuario) {
  const idEntrenador = await entrenadorDeSesion(idUsuario);
  return listarPorEntrenador(idEntrenador);
}

// Comprueba los campos y asigna el alta al entrenador de la sesión, no al del formulario.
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
