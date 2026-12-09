// Resuelve el entrenador que corresponde al usuario de la sesión.
const base = require('../config/base');

// Devuelve el entrenador de la sesión. Si no hay fila, devuelve null.
async function entrenadorDeSesion(idUsuario) {
  const [filas] = await base.query(
    'SELECT id_entrenador FROM ENTRENADOR WHERE id_usuario = ?',
    [idUsuario]
  );
  if (filas.length === 0) return null;
  return filas[0].id_entrenador;
}

module.exports = { entrenadorDeSesion };
