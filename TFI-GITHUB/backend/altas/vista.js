// Formulario de alta de administrador, entrenador y practicante.
const fs = require('fs');
const paginas = require('../config/paginas');
const path = require('path');
const { texto } = require('../comun/html');

// Arma el alta unificado y el aviso.
async function paginaAlta(res, aviso, rolElegido) {
  let pagina = fs.readFileSync(path.join(paginas, 'administrador', 'alta.html'), 'utf8');
  const rol = String(rolElegido || '');
  if (rol === 'administrador' || rol === 'entrenador' || rol === 'practicante') {
    pagina = pagina.replace(
      '<option value="' + rol + '">' + rol + '</option>',
      '<option value="' + rol + '" selected>' + rol + '</option>'
    );
  }
  pagina = pagina.replace(
    '<p id="aviso"></p>',
    '<p id="aviso">' + texto(aviso) + '</p>'
  );
  // Después de guardar, el aviso de alta se cierra solo o con Cerrar.
  if (aviso === 'Quedó guardado.') {
    pagina = pagina.replace(
      '</body>',
      '<div id="aviso-alta" class="aviso-alta" role="dialog" aria-modal="true" aria-labelledby="aviso-alta-texto">' +
        '<div class="aviso-alta-caja">' +
          '<p id="aviso-alta-texto">Usuario Creado Correctamente</p>' +
          '<button type="button" class="aviso-alta-cerrar">Cerrar</button>' +
        '</div>' +
      '</div>' +
      '<script src="/js/administrador/alta.js?v=alta"></script>' +
      '</body>'
    );
  }
  res.send(pagina);
}

module.exports = { paginaAlta };
