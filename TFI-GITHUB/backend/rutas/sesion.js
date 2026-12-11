// Entrar con usuario/contraseña y salir cerrando la sesión.
const rutas = require('express').Router();
const base = require('../config/base');
const fs = require('fs');
const paginas = require('../config/paginas');
const path = require('path');
const { texto } = require('../comun/html');
const { noSePudoLeer } = require('../comun/errores');
const { asegurarEsquema } = require('../comun/esquema');

// Cierra la sesión y vuelve al ingreso.
rutas.get('/salir', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/');
  });
});

// El mismo campo vale como nombre o como correo. La contraseña tiene que coincidir.
// Si hay más de una fila, no elige una: pide el correo.
// Si coincide una sola, abre el menú del rol. Si no, deja el aviso y el usuario escrito.
rutas.post('/ingreso', async (req, res) => {
  const usuario = String(req.body.usuario || '').trim();
  const contrasena = String(req.body.contrasena || '');
  const aviso = (textoAviso) => {
    const pagina = fs.readFileSync(path.join(paginas, 'ingreso.html'), 'utf8');
    const valor = texto(usuario).replace(/"/g, '&quot;');
    res.send(
      pagina
        .replace('<p id="aviso"></p>', '<p id="aviso">' + textoAviso + '</p>')
        .replace(
          '<input id="usuario" name="usuario" type="text" maxlength="120" autocomplete="username" required>',
          '<input id="usuario" name="usuario" type="text" maxlength="120" autocomplete="username" required value="' + valor + '">'
        )
    );
  };
  if (usuario === '' || contrasena === '') {
    aviso('Faltan el usuario o la contraseña.');
    return;
  }
  try {
    await asegurarEsquema();
    const [filas] = await base.query(
      'SELECT id_usuario, rol, nombre, estado FROM USUARIO WHERE contrasena = ? AND (nombre = ? OR correo = ?)',
      [contrasena, usuario, usuario]
    );
    if (filas.length === 0) {
      aviso('Usuario o contraseña no coinciden.');
      return;
    }
    if (filas.length > 1) {
      aviso('Ese nombre corresponde a más de una persona. Entrá con el correo.');
      return;
    }
    if (filas[0].estado === 'inactivo') {
      aviso('Esa cuenta está inactiva.');
      return;
    }
    req.session.id_usuario = filas[0].id_usuario;
    req.session.rol = filas[0].rol;
    req.session.nombre = filas[0].nombre;
    res.redirect('/' + filas[0].rol + '/menu.html');
  } catch (error) {
    noSePudoLeer(res, error);
  }
});

module.exports = rutas;
