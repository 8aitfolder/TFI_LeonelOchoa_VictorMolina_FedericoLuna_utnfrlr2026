const fs = require('fs');
const path = require('path');
const paginas = require('../config/paginas');
const { texto } = require('../comun/html');

// Completa la tabla y el aviso de la plantilla sin interpretar los campos como HTML.
function renderizarEjercicios(ejercicios, aviso) {
  let filas = '';
  for (const fila of ejercicios) {
    filas += '<tr><td>' + texto(fila.nombre) + '</td><td>' + texto(fila.detalle) + '</td></tr>';
  }
  if (ejercicios.length === 0) {
    filas = '<tr><td colspan="2">No hay ejercicios de este entrenador.</td></tr>';
  }
  let pagina = fs.readFileSync(path.join(paginas, 'entrenador', 'ejercicios.html'), 'utf8');
  pagina = pagina.replace(
    '<tbody id="lista-ejercicios"></tbody>',
    '<tbody id="lista-ejercicios">' + filas + '</tbody>'
  );
  return pagina.replace('<p id="aviso"></p>', '<p id="aviso">' + texto(aviso) + '</p>');
}

module.exports = { renderizarEjercicios };
