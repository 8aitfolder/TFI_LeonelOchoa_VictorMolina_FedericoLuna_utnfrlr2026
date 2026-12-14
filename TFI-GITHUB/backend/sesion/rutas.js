// Entrar con usuario/contraseña y salir cerrando la sesión.
const { intentarIngreso } = require('./servicio');
const { renderizarIngreso } = require('./vista');
const { noSePudoLeer } = require('../comun/errores');

// Rutas GET/POST de ingreso y salida.
function registrarSesion(app) {
  // Cierra la sesión y vuelve al ingreso.
  app.get('/salir', (req, res) => {
    req.session.destroy(() => {
      res.redirect('/');
    });
  });

  // El mismo campo vale como nombre o como correo. La contraseña tiene que coincidir.
  // Si hay más de una fila, no elige una: pide el correo.
  // Si coincide una sola, abre el menú del rol. Si no, deja el aviso y el usuario escrito.
  app.post('/ingreso', async (req, res) => {
    const usuario = String(req.body.usuario || '').trim();
    const contrasena = String(req.body.contrasena || '');
    try {
      const resultado = await intentarIngreso(usuario, contrasena);
      if (resultado.error) {
        res.send(renderizarIngreso(usuario, resultado.error));
        return;
      }
      req.session.id_usuario = resultado.cuenta.id_usuario;
      req.session.rol = resultado.cuenta.rol;
      req.session.nombre = resultado.cuenta.nombre;
      res.redirect('/' + resultado.cuenta.rol + '/menu.html');
    } catch (error) {
      noSePudoLeer(res, error);
    }
  });
}

module.exports = registrarSesion;
