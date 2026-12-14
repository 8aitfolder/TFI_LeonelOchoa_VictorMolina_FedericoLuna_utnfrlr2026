const fs = require('fs');
const path = require('path');
const paginas = require('../config/paginas');
const { texto } = require('../comun/html');

// Arma el ingreso con el aviso y el usuario ya escrito.
function renderizarIngreso(usuario, textoAviso) {
  const pagina = fs.readFileSync(path.join(paginas, 'ingreso.html'), 'utf8');
  const valor = texto(usuario).replace(/"/g, '&quot;');
  return pagina
    .replace('<p id="aviso"></p>', '<p id="aviso">' + textoAviso + '</p>')
    .replace(
      '<input id="usuario" name="usuario" type="text" maxlength="120" autocomplete="username" required>',
      '<input id="usuario" name="usuario" type="text" maxlength="120" autocomplete="username" required value="' + valor + '">'
    );
}

module.exports = { renderizarIngreso };
