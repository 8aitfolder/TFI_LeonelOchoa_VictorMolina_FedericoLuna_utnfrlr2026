// Lectura y escritura de RUTINA y RUTINA_EJERCICIO del entrenador.
const base = require('../config/base');

// True si ya hay una rutina con ese nombre para el entrenador.
async function existeRutinaConNombre(idEntrenador, nombre) {
  const [existentes] = await base.query(
    'SELECT id_rutina FROM RUTINA WHERE id_entrenador = ? AND nombre = ?',
    [idEntrenador, nombre]
  );
  return existentes.length > 0;
}

// Crea la rutina sin practicante.
async function insertarRutina(idEntrenador, nombre, alimentacion, descanso) {
  await base.query(
    'INSERT INTO RUTINA (id_entrenador, nombre, alimentacion, descanso_cuidado) VALUES (?, ?, ?, ?)',
    [idEntrenador, nombre, alimentacion, descanso]
  );
}

// True si la rutina es de ese entrenador.
async function rutinaDelEntrenador(idRutina, idEntrenador) {
  const [rutina] = await base.query(
    'SELECT id_rutina FROM RUTINA WHERE id_rutina = ? AND id_entrenador = ?',
    [idRutina, idEntrenador]
  );
  return rutina.length > 0;
}

// True si el ejercicio es de ese entrenador o de la lista común.
async function ejercicioDisponible(idEjercicio, idEntrenador) {
  const [ejercicio] = await base.query(
    'SELECT id_ejercicio FROM EJERCICIO WHERE id_ejercicio = ? AND (id_entrenador = ? OR id_entrenador IS NULL)',
    [idEjercicio, idEntrenador]
  );
  return ejercicio.length > 0;
}

// True si ese orden ya está usado en la rutina.
async function ordenOcupado(idRutina, orden) {
  const [ocupado] = await base.query(
    'SELECT id_ejercicio FROM RUTINA_EJERCICIO WHERE id_rutina = ? AND orden = ?',
    [idRutina, orden]
  );
  return ocupado.length > 0;
}

// Agrega el ejercicio a la rutina con orden, series y repeticiones.
async function insertarEjercicioEnRutina(idRutina, idEjercicio, orden, series, repeticiones) {
  await base.query(
    'INSERT INTO RUTINA_EJERCICIO (id_rutina, id_ejercicio, orden, series, repeticiones) VALUES (?, ?, ?, ?, ?)',
    [idRutina, idEjercicio, orden, series, repeticiones]
  );
}

// Orden del ejercicio en la rutina del entrenador. Nulo si no está.
async function ordenActualDelEjercicio(idRutina, idEjercicio, idEntrenador) {
  const [actual] = await base.query(
    'SELECT re.orden FROM RUTINA_EJERCICIO re JOIN RUTINA r ON r.id_rutina = re.id_rutina ' +
    'WHERE re.id_rutina = ? AND re.id_ejercicio = ? AND r.id_entrenador = ?',
    [idRutina, idEjercicio, idEntrenador]
  );
  return actual.length === 0 ? null : actual[0].orden;
}

// Vecino anterior o siguiente según el sentido. Nulo si no hay.
async function vecinoDeOrden(idRutina, orden, sentido) {
  const comparacion = sentido === 'subir' ? '<' : '>';
  const direccion = sentido === 'subir' ? 'DESC' : 'ASC';
  const [vecino] = await base.query(
    'SELECT id_ejercicio, orden FROM RUTINA_EJERCICIO WHERE id_rutina = ? AND orden ' +
      comparacion + ' ? ORDER BY orden ' + direccion + ' LIMIT 1',
    [idRutina, orden]
  );
  return vecino.length === 0 ? null : vecino[0];
}

// Intercambia el orden de dos ejercicios de la misma rutina.
async function intercambiarOrdenes(idRutina, idEjercicio, ordenActual, idVecino, ordenVecino) {
  const conexion = await base.getConnection();
  try {
    await conexion.beginTransaction();
    await conexion.query(
      'UPDATE RUTINA_EJERCICIO SET orden = ? WHERE id_rutina = ? AND id_ejercicio = ?',
      [ordenVecino, idRutina, idEjercicio]
    );
    await conexion.query(
      'UPDATE RUTINA_EJERCICIO SET orden = ? WHERE id_rutina = ? AND id_ejercicio = ?',
      [ordenActual, idRutina, idVecino]
    );
    await conexion.commit();
  } catch (error) {
    await conexion.rollback();
    throw error;
  } finally {
    conexion.release();
  }
}

// Saca el ejercicio de la rutina. Devuelve cuántas filas borró.
async function sacarEjercicioDeRutina(idRutina, idEjercicio, idEntrenador) {
  const [resultado] = await base.query(
    'DELETE re FROM RUTINA_EJERCICIO re JOIN RUTINA r ON r.id_rutina = re.id_rutina ' +
    'WHERE re.id_rutina = ? AND re.id_ejercicio = ? AND r.id_entrenador = ?',
    [idRutina, idEjercicio, idEntrenador]
  );
  return resultado.affectedRows;
}

module.exports = {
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
};
