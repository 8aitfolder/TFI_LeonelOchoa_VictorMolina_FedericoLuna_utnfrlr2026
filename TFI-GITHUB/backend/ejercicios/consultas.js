const base = require('../config/base');

// Trae solo los ejercicios propios, en el orden en que se muestran en la tabla.
async function listarPorEntrenador(idEntrenador) {
  const [ejercicios] = await base.query(
    'SELECT nombre, detalle FROM EJERCICIO WHERE id_entrenador = ? ORDER BY nombre',
    [idEntrenador]
  );
  return ejercicios;
}

// Guarda el ejercicio con el entrenador que se obtuvo de la sesión.
async function insertarEjercicio({ idEntrenador, nombre, detalle }) {
  await base.query(
    'INSERT INTO EJERCICIO (id_entrenador, nombre, detalle) VALUES (?, ?, ?)',
    [idEntrenador, nombre, detalle]
  );
}

module.exports = { listarPorEntrenador, insertarEjercicio };
