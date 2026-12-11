// Elige el tema de color y lo guarda en el navegador hasta que se cambie.
(function () {
  var CLAVE = 'atlas-tema';
  var temas = ['original', 'claro', 'oscuro', 'alto'];
  var nombres = {
    original: 'Original',
    claro: 'Claro',
    oscuro: 'Oscuro',
    alto: 'Alto contraste'
  };

  function leer() {
    try {
      var t = localStorage.getItem(CLAVE) || 'original';
      if (temas.indexOf(t) === -1) return 'original';
      return t;
    } catch (e) {
      return 'original';
    }
  }

  function aplicar(tema) {
    if (temas.indexOf(tema) === -1) tema = 'original';
    document.documentElement.setAttribute('data-tema', tema);
    try {
      localStorage.setItem(CLAVE, tema);
    } catch (e) {}
    var select = document.getElementById('atlas-tema');
    if (select && select.value !== tema) select.value = tema;
  }

  function armarSelector() {
    if (document.getElementById('atlas-tema-caja')) return;
    var caja = document.createElement('div');
    caja.id = 'atlas-tema-caja';
    caja.className = 'tema-caja';
    var label = document.createElement('label');
    label.setAttribute('for', 'atlas-tema');
    label.textContent = 'Tema';
    var select = document.createElement('select');
    select.id = 'atlas-tema';
    select.setAttribute('aria-label', 'Tema de color');
    for (var i = 0; i < temas.length; i += 1) {
      var op = document.createElement('option');
      op.value = temas[i];
      op.textContent = nombres[temas[i]];
      select.appendChild(op);
    }
    select.value = leer();
    select.addEventListener('change', function () {
      aplicar(select.value);
    });
    caja.appendChild(label);
    caja.appendChild(select);

    var header = document.querySelector('header');
    if (header) {
      var salir = header.querySelector('a[href="/salir"]');
      if (salir) {
        var grupo = document.createElement('div');
        grupo.className = 'tema-salida';
        header.insertBefore(grupo, salir);
        grupo.appendChild(caja);
        grupo.appendChild(salir);
        salir.setAttribute('aria-label', 'Salir');
      } else {
        header.appendChild(caja);
      }
    } else {
      document.body.appendChild(caja);
    }
  }

  aplicar(leer());
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', armarSelector);
  } else {
    armarSelector();
  }
})();
