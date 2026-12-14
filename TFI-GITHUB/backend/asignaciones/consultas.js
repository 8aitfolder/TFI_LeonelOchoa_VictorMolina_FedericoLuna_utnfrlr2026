// Lectura y escritura de ASIGNACION para unir o sacar una rutina.
const base = require('../config/base');

// True si la rutina es de ese entrenador.
async function rutinaDelEntrenador(idRutina, idEntrenador) {
  const [filas] = await base.query(
    'SELECT id_rutina FROM RUTINA WHERE id_rutina = ? AND id_entrenador = ?',
    [idRutina, idEntrenador]
  );
  return filas.length > 0;
}

// True si el practicante está a cargo de ese entrenador.
async function practicanteDelEntrenador(idPracticante, idEntrenador) {
  const [filas] = await base.query(
    'SELECT id_practicante FROM PRACTICANTE WHERE id_practicante = ? AND id_entrenador = ?',
    [idPracticante, idEntrenador]
  );
  return filas.length > 0;
}

// Une la rutina al practicante. No copia la rutina.
async function insertarAsignacion(idRutina, idPracticante) {
  await base.query(
    'INSERT INTO ASIGNACION (id_rutina, id_practicante) VALUES (?, ?)',
    [idRutina, idPracticante]
  );
}

// Saca la asignación si la rutina es de ese entrenador. Devuelve cuántas filas borró.
async function borrarAsignacion(idAsignacion, idEntrenador) {
  const [resultado] = await base.query(
    'DELETE a FROM ASIGNACION a JOIN RUTINA r ON r.id_rutina = a.id_rutina ' +
    'WHERE a.id_asignacion = ? AND r.id_entrenador = ?',
    [idAsignacion, idEntrenador]
  );
  return resultado.affectedRows;
}

module.exports = {
  borrarAsignacion,
  insertarAsignacion,
  practicanteDelEntrenador,
  rutinaDelEntrenador
};
