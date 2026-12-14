// Tres cosas de todas las pantallas de rol: permiso, reglas del día y nombre arriba.
const fs = require('fs');
const { texto } = require('../comun/html');
const { noSePudoLeer } = require('../comun/errores');
const { aplicarReglasDelDia } = require('../servicios/mantenimiento');
const { asegurarEsquema } = require('../comun/esquema');

// Sin sesión, una pantalla de rol vuelve al ingreso.
// Con otro rol, vuelve al menú de quien entró.
function protegerRol(req, res, next) {
  let pedido = '';
  if (req.path.startsWith('/administrador/')) pedido = 'administrador';
  if (req.path.startsWith('/entrenador/')) pedido = 'entrenador';
  if (req.path.startsWith('/practicante/')) pedido = 'practicante';
  if (pedido === '') {
    next();
    return;
  }
  if (!req.session.rol) {
    res.redirect('/');
    return;
  }
  if (req.session.rol !== pedido) {
    res.redirect('/' + req.session.rol + '/menu.html');
    return;
  }
  next();
}

// Con sesión, en una pantalla de rol, aplica una vez al día el pase de consultas, el cierre de rutinas y el soltado de horarios.
// No se repite al abrir cada pantalla ni al pedir css: si nadie entra ese día, no corre.
async function aplicarMantenimiento(req, res, next) {
  if (!req.session || !req.session.rol) {
    next();
    return;
  }
  if (
    !req.path.startsWith('/administrador/') &&
    !req.path.startsWith('/entrenador/') &&
    !req.path.startsWith('/practicante/')
  ) {
    next();
    return;
  }
  try {
    await asegurarEsquema();
    await aplicarReglasDelDia();
    next();
  } catch (error) {
    noSePudoLeer(res, error);
  }
}

// En el encabezado, el rol queda con el nombre de quien entró.
function prepararRespuesta(req, res, next) {
  const rol = req.session && req.session.rol;
  const nombre = req.session && req.session.nombre;
  if (!rol || !nombre) {
    next();
    return;
  }
  const etiqueta = rol.charAt(0).toUpperCase() + rol.slice(1);
  const marca = '<p>' + etiqueta + '</p>';
  const puesto = '<p>' + etiqueta + ': ' + texto(nombre) + '</p>';
  const enviar = res.send.bind(res);
  res.send = (cuerpo) => {
    if (typeof cuerpo === 'string') {
      cuerpo = cuerpo.replace(marca, puesto);
      if (cuerpo.includes('</body>') && !cuerpo.includes('/js/compartido/tablas.js')) {
        cuerpo = cuerpo.replace('</body>', '<script src="/js/compartido/tablas.js"></script></body>');
      }
    }
    return enviar(cuerpo);
  };
  const enviarArchivo = res.sendFile.bind(res);
  res.sendFile = (ruta, opciones, callback) => {
    if (!String(ruta).endsWith('.html')) return enviarArchivo(ruta, opciones, callback);
    fs.readFile(ruta, 'utf8', (error, html) => {
      if (error) {
        const aviso = typeof opciones === 'function' ? opciones : callback;
        if (typeof aviso === 'function') aviso(error);
        return;
      }
      res.send(html);
    });
  };
  next();
}

module.exports = { aplicarMantenimiento, prepararRespuesta, protegerRol };
