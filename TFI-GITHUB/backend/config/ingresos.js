// Aplica al usuario de cada correo la contraseña que está en el entorno.
const base = require('./base');

const cuentas = [
  ['ATLAS_ADMIN_CORREO', 'ATLAS_ADMIN_CLAVE'],
  ['ATLAS_ADMIN2_CORREO', 'ATLAS_ADMIN2_CLAVE'],
  ['ATLAS_ENTRENADOR_CORREO', 'ATLAS_ENTRENADOR_CLAVE'],
  ['ATLAS_ENTRENADOR2_CORREO', 'ATLAS_ENTRENADOR2_CLAVE'],
  ['ATLAS_PRACTICANTE_CORREO', 'ATLAS_PRACTICANTE_CLAVE'],
  ['ATLAS_PRACTICANTE2_CORREO', 'ATLAS_PRACTICANTE2_CLAVE'],
  ['ATLAS_LIBRE_CORREO', 'ATLAS_LIBRE_CLAVE']
];

// Si el correo y la clave están definidos, esa cuenta entra con esa clave.
async function aplicarIngresosDeEntorno() {
  for (const [nombreCorreo, nombreClave] of cuentas) {
    const correo = String(process.env[nombreCorreo] || '').trim();
    const clave = String(process.env[nombreClave] || '').trim();
    if (correo === '' || clave === '') continue;
    await base.query('UPDATE USUARIO SET contrasena = ? WHERE correo = ?', [clave, correo]);
  }
}

module.exports = { aplicarIngresosDeEntorno };
