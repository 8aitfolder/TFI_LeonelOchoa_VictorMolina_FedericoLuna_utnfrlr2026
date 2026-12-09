// Escapa el contenido de texto que se inserta en las páginas.


// Deja el texto del formulario como texto, para que no se interprete como HTML.
function texto(valor) {
  return String(valor)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

module.exports = { texto };
