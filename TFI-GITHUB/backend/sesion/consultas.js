const base = require('../config/base');

// Busca cuentas que coincidan con la contraseña y el nombre o el correo.
async function buscarPorIngreso(contrasena, usuario) {
  const [filas] = await base.query(
    'SELECT id_usuario, rol, nombre, estado FROM USUARIO WHERE contrasena = ? AND (nombre = ? OR correo = ?)',
    [contrasena, usuario, usuario]
  );
  return filas;
}

module.exports = { buscarPorIngreso };
