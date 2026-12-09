// Relee una plantilla HTML y deja el aviso en el párrafo de arriba.
const fs = require('fs');
const { texto } = require('../comun/html');

// Vuelve a mostrar una página y deja el texto en el aviso.
function paginaConAviso(res, archivo, aviso) {
  const pagina = fs.readFileSync(archivo, 'utf8');
  res.send(pagina.replace(
    '<p id="aviso"></p>',
    '<p id="aviso">' + texto(aviso) + '</p>'
  ));
}
