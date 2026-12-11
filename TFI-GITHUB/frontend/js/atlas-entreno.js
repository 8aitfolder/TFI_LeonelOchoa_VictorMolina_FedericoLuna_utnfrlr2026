// Marcas del entrenamiento del día. Quedan en el navegador: no se pierden al bloquear, cambiar de app o recargar.
(function () {
  var caja = document.getElementById('marcas-entreno') || document.getElementById('rutinas-asignadas');
  if (!caja) return;
  var filas = caja.querySelectorAll('tr[data-clave]');
  if (filas.length === 0) return;

  var usuario = caja.getAttribute('data-usuario') ||
    (document.getElementById('rutinas-asignadas') && document.getElementById('rutinas-asignadas').getAttribute('data-usuario')) ||
    '0';

  function hoy() {
    var d = new Date();
    var mes = String(d.getMonth() + 1).padStart(2, '0');
    var dia = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + mes + '-' + dia;
  }

  function claveGuardado() {
    return 'atlas-entreno-' + usuario + '-' + hoy();
  }

  function leer() {
    try {
      var crudo = localStorage.getItem(claveGuardado());
      return crudo ? JSON.parse(crudo) : {};
    } catch (e) {
      return {};
    }
  }

  function guardar(datos) {
    try {
      localStorage.setItem(claveGuardado(), JSON.stringify(datos));
    } catch (e) {}
  }

  function limpiarViejos() {
    var prefijo = 'atlas-entreno-' + usuario + '-';
    var actual = claveGuardado();
    var sacar = [];
    for (var i = 0; i < localStorage.length; i += 1) {
      var k = localStorage.key(i);
      if (k && k.indexOf(prefijo) === 0 && k !== actual) sacar.push(k);
    }
    for (var j = 0; j < sacar.length; j += 1) localStorage.removeItem(sacar[j]);
  }

  function estadoDe(datos, clave, series, reps) {
    if (!datos[clave]) {
      datos[clave] = { hechas: [], repeticiones: [] };
    }
    var fila = datos[clave];
    if (!Array.isArray(fila.hechas)) fila.hechas = [];
    if (!Array.isArray(fila.repeticiones)) fila.repeticiones = [];
    while (fila.hechas.length < series) fila.hechas.push(false);
    while (fila.repeticiones.length < series) fila.repeticiones.push(reps);
    fila.hechas.length = series;
    fila.repeticiones.length = series;
    return fila;
  }

  // Pinta, en la fila de cada ejercicio, sus series y las repeticiones de cada una.
  function pintar() {
    limpiarViejos();
    var datos = leer();
    var actuales = caja.querySelectorAll('tr[data-clave]');
    for (var i = 0; i < actuales.length; i += 1) {
      var fila = actuales[i];
      var clave = fila.getAttribute('data-clave');
      var series = Number(fila.getAttribute('data-series')) || 0;
      var reps = Number(fila.getAttribute('data-repeticiones')) || 0;
      var marca = estadoDe(datos, clave, series, reps);
      var celdaSeries = fila.querySelector('.series-celda');
      var celdaReps = fila.querySelector('.reps-celda');
      if (!celdaSeries || !celdaReps) continue;
      var hechas = 0;
      for (var h = 0; h < series; h += 1) {
        if (marca.hechas[h]) hechas += 1;
      }
      var htmlSeries =
        '<span class="dato-nombre">Series</span>' +
        '<p class="series-hechas"><span class="dato-nombre">Series hechas</span> <span class="dato-valor">' + hechas + '</span> / ' + series + '</p>' +
        '<div class="series-lista">';
      var htmlReps =
        '<span class="dato-nombre">Repeticiones</span>' +
        '<div class="reps-lista">';
      for (var s = 0; s < series; s += 1) {
        var hecha = !!marca.hechas[s];
        var hechasReps = Number(marca.repeticiones[s]);
        if (!Number.isFinite(hechasReps)) hechasReps = reps;
        htmlSeries +=
          '<button type="button" class="serie-boton' + (hecha ? ' hecha' : '') + '" data-serie="' + s + '" aria-pressed="' + (hecha ? 'true' : 'false') + '">' +
          'Serie ' + (s + 1) +
          '</button>';
        htmlReps +=
          '<span class="serie-reps">' +
          '<span class="serie-reps-nombre">Serie ' + (s + 1) + '</span>' +
          '<button type="button" class="serie-menos" data-serie="' + s + '" aria-label="Restar repetición">−</button>' +
          '<span>' + hechasReps + '</span>' +
          '<button type="button" class="serie-mas" data-serie="' + s + '" aria-label="Sumar repetición">+</button>' +
          '</span>';
      }
      celdaSeries.innerHTML = htmlSeries + '</div>';
      celdaReps.innerHTML = htmlReps + '</div>';
    }
    guardar(datos);
  }

  caja.addEventListener('click', function (evento) {
    var boton = evento.target.closest('button');
    if (!boton || !caja.contains(boton)) return;
    var fila = boton.closest('tr[data-clave]');
    if (!fila || !fila.getAttribute('data-clave')) return;
    var clave = fila.getAttribute('data-clave');
    var series = Number(fila.getAttribute('data-series')) || 0;
    var reps = Number(fila.getAttribute('data-repeticiones')) || 0;
    var indice = Number(boton.getAttribute('data-serie'));
    var datos = leer();
    var marca = estadoDe(datos, clave, series, reps);
    if (boton.classList.contains('serie-boton')) {
      marca.hechas[indice] = !marca.hechas[indice];
    } else if (boton.classList.contains('serie-menos')) {
      marca.repeticiones[indice] = Math.max(0, Number(marca.repeticiones[indice]) - 1);
    } else if (boton.classList.contains('serie-mas')) {
      marca.repeticiones[indice] = Number(marca.repeticiones[indice]) + 1;
    } else {
      return;
    }
    guardar(datos);
    pintar();
  });

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) pintar();
  });
  window.addEventListener('pageshow', pintar);
  pintar();
})();
