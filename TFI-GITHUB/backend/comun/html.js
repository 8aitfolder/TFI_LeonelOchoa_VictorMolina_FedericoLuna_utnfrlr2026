// Texto que va a la página: se escapa para que no se lea como HTML.


// Cambia <, >, & y comillas para mostrar el texto tal cual lo escribió la persona.
function texto(valor) {
  return String(valor)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

module.exports = { texto };
