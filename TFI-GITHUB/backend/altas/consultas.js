// INSERTs de alta: USUARIO solo, o USUARIO con ENTRENADOR o PRACTICANTE.
const base = require('../config/base');

// Crea un administrador en USUARIO.
async function insertarAdministrador(nombre, correo, contrasena) {
  await base.query(
    'INSERT INTO USUARIO (nombre, correo, contrasena, rol) VALUES (?, ?, ?, ?)',
    [nombre, correo, contrasena, 'administrador']
  );
}

// Crea un entrenador: USUARIO y fila en ENTRENADOR en la misma transacción.
async function insertarEntrenador(nombre, correo, contrasena) {
  const conexion = await base.getConnection();
  try {
    await conexion.beginTransaction();
    const [resultado] = await conexion.query(
      'INSERT INTO USUARIO (nombre, correo, contrasena, rol) VALUES (?, ?, ?, ?)',
      [nombre, correo, contrasena, 'entrenador']
    );
    await conexion.query(
      'INSERT INTO ENTRENADOR (id_usuario) VALUES (?)',
      [resultado.insertId]
    );
    await conexion.commit();
  } catch (error) {
    await conexion.rollback();
    throw error;
  } finally {
    conexion.release();
  }
}

// Crea un practicante: USUARIO y fila en PRACTICANTE sin entrenador asignado.
async function insertarPracticante(nombre, correo, contrasena, estado) {
  const conexion = await base.getConnection();
  try {
    await conexion.beginTransaction();
    const [resultado] = await conexion.query(
      'INSERT INTO USUARIO (nombre, correo, contrasena, rol) VALUES (?, ?, ?, ?)',
      [nombre, correo, contrasena, 'practicante']
    );
    // El entrenador queda vacío: se asigna cuando el practicante elige un horario.
    await conexion.query(
      'INSERT INTO PRACTICANTE (id_usuario, id_entrenador, estado) VALUES (?, ?, ?)',
      [resultado.insertId, null, estado]
    );
    await conexion.commit();
  } catch (error) {
    await conexion.rollback();
    throw error;
  } finally {
    conexion.release();
  }
}

module.exports = {
  insertarAdministrador,
  insertarEntrenador,
  insertarPracticante
};
