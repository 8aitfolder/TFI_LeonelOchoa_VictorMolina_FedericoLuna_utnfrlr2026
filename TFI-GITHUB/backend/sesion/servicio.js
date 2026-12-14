const { asegurarEsquema } = require('../comun/esquema');
const { buscarPorIngreso } = require('./consultas');

// Dice si faltan usuario o contraseña.
function validarCampos(usuario, contrasena) {
  if (usuario === '' || contrasena === '') {
    return 'Faltan el usuario o la contraseña.';
  }
  return '';
}

// Elige el aviso o la fila única que puede entrar.
function decidirIngreso(filas) {
  if (filas.length === 0) {
    return { error: 'Usuario o contraseña no coinciden.' };
  }
  if (filas.length > 1) {
    return { error: 'Ese nombre corresponde a más de una persona. Entrá con el correo.' };
  }
  if (filas[0].estado === 'inactivo') {
    return { error: 'Esa cuenta está inactiva.' };
  }
  return { cuenta: filas[0] };
}

// Compara usuario, contraseña y correo con USUARIO y deja la cuenta del rol.
async function intentarIngreso(usuario, contrasena) {
  const falta = validarCampos(usuario, contrasena);
  if (falta) {
    return { error: falta };
  }
  await asegurarEsquema();
  const filas = await buscarPorIngreso(contrasena, usuario);
  return decidirIngreso(filas);
}

module.exports = { intentarIngreso };
