// Saca el id_entrenador del usuario que está logueado.
const base = require('../config/base');

// Si ese usuario no tiene ficha de entrenador, vuelve null.
async function entrenadorDeSesion(idUsuario) {
  const [filas] = await base.query(
    'SELECT id_entrenador FROM ENTRENADOR WHERE id_usuario = ?',
    [idUsuario]
  );
  if (filas.length === 0) return null;
  return filas[0].id_entrenador;
}

module.exports = { entrenadorDeSesion };
