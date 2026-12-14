// Lectura y escritura de PRACTICANTE, USUARIO y ENTRENADOR en fichas.
const base = require('../config/base');

// Pasa el practicante a activo o inactivo. Devuelve cuántas filas tocó.
async function actualizarEstadoPracticante(idPracticante, estado) {
  const [resultado] = await base.query(
    'UPDATE PRACTICANTE SET estado = ? WHERE id_practicante = ?',
    [estado, idPracticante]
  );
  return resultado.affectedRows;
}

// Lee rol y estado de la cuenta. Vacío si no está.
async function leerUsuarioCuenta(idUsuario) {
  const [filas] = await base.query(
    'SELECT id_usuario, rol, estado FROM USUARIO WHERE id_usuario = ?',
    [idUsuario]
  );
  return filas;
}

// Cuántos administradores activos hay.
async function contarAdminsActivos() {
  const [cuenta] = await base.query(
    "SELECT COUNT(*) AS n FROM USUARIO WHERE rol = 'administrador' AND estado = 'activo'"
  );
  return Number(cuenta[0].n);
}

// Deja activa o inactiva la cuenta. No borra la fila.
async function actualizarEstadoUsuario(idUsuario, estado) {
  await base.query(
    'UPDATE USUARIO SET estado = ? WHERE id_usuario = ?',
    [estado, idUsuario]
  );
}

// True si ese entrenador existe.
async function existeEntrenador(idEntrenador) {
  const [entrenadores] = await base.query(
    'SELECT id_entrenador FROM ENTRENADOR WHERE id_entrenador = ?',
    [idEntrenador]
  );
  return entrenadores.length > 0;
}

module.exports = {
  actualizarEstadoPracticante,
  actualizarEstadoUsuario,
  contarAdminsActivos,
  existeEntrenador,
  leerUsuarioCuenta
};
