const base = require('../config/base');

// Lista los ejercicios de ese entrenador, ordenados por nombre.
async function listarPorEntrenador(idEntrenador) {
  const [ejercicios] = await base.query(
    'SELECT nombre, detalle FROM EJERCICIO WHERE id_entrenador = ? ORDER BY nombre',
    [idEntrenador]
  );
  return ejercicios;
}

// Guarda un ejercicio nuevo de ese entrenador.
async function insertarEjercicio({ idEntrenador, nombre, detalle }) {
  await base.query(
    'INSERT INTO EJERCICIO (id_entrenador, nombre, detalle) VALUES (?, ?, ?)',
    [idEntrenador, nombre, detalle]
  );
}

module.exports = { listarPorEntrenador, insertarEjercicio };
