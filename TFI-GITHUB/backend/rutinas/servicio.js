// Reglas de rutina: crear, agregar ejercicio, subir, bajar o sacar.
const { entrenadorDeSesion } = require('../comun/entrenador');
const {
  ejercicioDisponible,
  existeRutinaConNombre,
  insertarEjercicioEnRutina,
  insertarRutina,
  intercambiarOrdenes,
  ordenActualDelEjercicio,
  ordenOcupado,
  rutinaDelEntrenador,
  sacarEjercicioDeRutina,
  vecinoDeOrden
} = require('./consultas');

// Crea la rutina sin practicante. Los consejos se guardan solo si el tick vino marcado.
async function crearRutina(idUsuario, cuerpo) {
  const nombre = String(cuerpo.nombre || '').trim();
  const quiereConsejos = cuerpo.consejos === 'si';
  let alimentacion = '';
  let descanso = '';
  if (nombre === '' || nombre.length > 80) {
    return { aviso: 'Falta el nombre.' };
  }
  if (quiereConsejos) {
    alimentacion = String(cuerpo.alimentacion || '').trim();
    descanso = String(cuerpo.descanso_cuidado || '').trim();
    if (alimentacion === '' || alimentacion.length > 255 || descanso === '' || descanso.length > 255) {
      return { aviso: 'Faltan la alimentación o el descanso.' };
    }
  }
  const idEntrenador = await entrenadorDeSesion(idUsuario);
  if (idEntrenador === null) {
    return { aviso: 'Esta sesión no tiene entrenador.' };
  }
  if (await existeRutinaConNombre(idEntrenador, nombre)) {
    return { aviso: 'Ya existe una rutina con ese nombre.' };
  }
  await insertarRutina(idEntrenador, nombre, alimentacion, descanso);
  return { redirigir: '/entrenador/rutina.html?aviso=creada' };
}

// Agrega un ejercicio de este entrenador a una rutina suya.
async function agregarEjercicio(idUsuario, cuerpo) {
  const idRutina = Number(cuerpo.id_rutina);
  const idEjercicio = Number(cuerpo.id_ejercicio);
  const orden = Number(cuerpo.orden);
  const series = Number(cuerpo.series);
  const repeticiones = Number(cuerpo.repeticiones);
  if (!Number.isInteger(idRutina) || idRutina <= 0 || !Number.isInteger(idEjercicio) || idEjercicio <= 0) {
    return { aviso: 'Elegí una rutina y un ejercicio.' };
  }
  if (!Number.isInteger(orden) || orden < 1 || !Number.isInteger(series) || series < 1 || !Number.isInteger(repeticiones) || repeticiones < 1) {
    return { aviso: 'Orden, series y repeticiones tienen que ser 1 o más.' };
  }
  const idEntrenador = await entrenadorDeSesion(idUsuario);
  if (idEntrenador === null) {
    return { aviso: 'Esta sesión no tiene entrenador.' };
  }
  const esRutina = await rutinaDelEntrenador(idRutina, idEntrenador);
  const esEjercicio = await ejercicioDisponible(idEjercicio, idEntrenador);
  if (!esRutina || !esEjercicio) {
    return { aviso: 'La rutina o el ejercicio no son de este entrenador.' };
  }
  if (await ordenOcupado(idRutina, orden)) {
    return { aviso: 'Ese orden ya está usado.' };
  }
  try {
    await insertarEjercicioEnRutina(idRutina, idEjercicio, orden, series, repeticiones);
    return { redirigir: '/entrenador/rutina.html?aviso=agregado' };
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return { aviso: 'Ese ejercicio ya está en la rutina.' };
    }
    throw error;
  }
}

// Cambia el orden con el ejercicio anterior o el siguiente de la misma rutina.
async function moverEjercicio(idUsuario, cuerpo, sentido) {
  const idRutina = Number(cuerpo.id_rutina);
  const idEjercicio = Number(cuerpo.id_ejercicio);
  const idEntrenador = await entrenadorDeSesion(idUsuario);
  if (idEntrenador === null) {
    return { aviso: 'Esta sesión no tiene entrenador.' };
  }
  const ordenActual = await ordenActualDelEjercicio(idRutina, idEjercicio, idEntrenador);
  if (ordenActual === null) {
    return { aviso: 'Ese ejercicio no está en la rutina.' };
  }
  const vecino = await vecinoDeOrden(idRutina, ordenActual, sentido);
  if (vecino === null) {
    const aviso = sentido === 'subir' ? 'primero' : 'ultimo';
    return { redirigir: '/entrenador/rutina.html?aviso=' + aviso };
  }
  await intercambiarOrdenes(idRutina, idEjercicio, ordenActual, vecino.id_ejercicio, vecino.orden);
  return { redirigir: '/entrenador/rutina.html?aviso=movido' };
}

// Saca el ejercicio de la rutina. No borra el ejercicio ni la rutina.
async function sacarEjercicio(idUsuario, cuerpo) {
  const idRutina = Number(cuerpo.id_rutina);
  const idEjercicio = Number(cuerpo.id_ejercicio);
  const idEntrenador = await entrenadorDeSesion(idUsuario);
  if (idEntrenador === null) {
    return { aviso: 'Esta sesión no tiene entrenador.' };
  }
  const afectadas = await sacarEjercicioDeRutina(idRutina, idEjercicio, idEntrenador);
  if (afectadas === 0) {
    return { aviso: 'Ese ejercicio no está en la rutina.' };
  }
  return { redirigir: '/entrenador/rutina.html?aviso=eliminado' };
}

module.exports = {
  agregarEjercicio,
  crearRutina,
  moverEjercicio,
  sacarEjercicio
};
