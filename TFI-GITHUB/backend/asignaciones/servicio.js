// Reglas de asignación: validar rutina y practicante, unir o sacar.
const { entrenadorDeSesion } = require('../comun/entrenador');
const {
  borrarAsignacion,
  insertarAsignacion,
  practicanteDelEntrenador,
  rutinaDelEntrenador
} = require('./consultas');

// Valida los ids del formulario. Sin tocar la base todavía.
function prepararAsignacion(cuerpo) {
  const idRutina = Number(cuerpo.id_rutina);
  const idPracticante = Number(cuerpo.id_practicante);
  if (!Number.isInteger(idRutina) || idRutina <= 0 || !Number.isInteger(idPracticante) || idPracticante <= 0) {
    return { aviso: 'Elegí una rutina y un practicante.' };
  }
  return { idRutina, idPracticante };
}

// Asigna una rutina de este entrenador a un practicante a su cargo.
async function asignar(idUsuario, cuerpo) {
  const preparado = prepararAsignacion(cuerpo);
  if (preparado.aviso) return preparado;

  const idEntrenador = await entrenadorDeSesion(idUsuario);
  if (idEntrenador === null) {
    return { aviso: 'Esta sesión no tiene entrenador.' };
  }

  const esRutina = await rutinaDelEntrenador(preparado.idRutina, idEntrenador);
  const esPracticante = await practicanteDelEntrenador(preparado.idPracticante, idEntrenador);
  if (!esRutina || !esPracticante) {
    return { aviso: 'La rutina o el practicante no son de este entrenador.' };
  }

  try {
    await insertarAsignacion(preparado.idRutina, preparado.idPracticante);
    return { aviso: 'Quedó asignada.' };
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return { aviso: 'Ese practicante ya tiene esta rutina.' };
    }
    throw error;
  }
}

// Saca la rutina de un practicante. Sin confirmar, pide la confirmación.
async function sacar(idUsuario, cuerpo) {
  const idAsignacion = Number(cuerpo.id_asignacion);
  if (cuerpo.confirmar !== 'si' || !Number.isInteger(idAsignacion) || idAsignacion <= 0) {
    const consulta = Number.isInteger(idAsignacion) && idAsignacion > 0 ? '?sacar=' + idAsignacion : '';
    return { redirigir: '/entrenador/asignacion.html' + consulta };
  }

  const idEntrenador = await entrenadorDeSesion(idUsuario);
  if (idEntrenador === null) {
    return { aviso: 'Esta sesión no tiene entrenador.' };
  }

  const afectadas = await borrarAsignacion(idAsignacion, idEntrenador);
  return {
    redirigir: '/entrenador/asignacion.html?aviso=' + (afectadas === 0 ? '' : 'sacada')
  };
}

module.exports = { asignar, sacar };
