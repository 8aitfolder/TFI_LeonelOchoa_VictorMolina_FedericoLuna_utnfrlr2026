// Copia el título de cada columna a su celda.
// En pantalla chica el título se lee junto al valor.
function etiquetarTablas() {
  const tablas = document.querySelectorAll('table');
  for (const tabla of tablas) {
    const titulos = [];
    const cabezas = tabla.querySelectorAll('thead th');
    for (const cabeza of cabezas) titulos.push(cabeza.textContent.trim());
    if (titulos.length === 0) continue;
    const filas = tabla.querySelectorAll('tbody tr');
    for (const fila of filas) {
      const celdas = fila.querySelectorAll('td');
      if (celdas.length !== titulos.length) continue;
      for (let i = 0; i < celdas.length; i += 1) {
        celdas[i].setAttribute('data-etiqueta', titulos[i]);
      }
    }
  }
}

etiquetarTablas();

// Escapa el texto que se muestra en el resultado de la búsqueda.
function escaparTexto(valor) {
  return String(valor)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Arma el enlace para iniciar o abrir el chat con esa persona.
function enlaceChat(bloque, idUsuario) {
  var ruta = bloque.getAttribute('data-ruta-menu') || '';
  var param = bloque.getAttribute('data-param-chat') || 'chat';
  var form = bloque.querySelector('.buscar-chat');
  var partes = [];
  if (form) {
    var ocultos = form.querySelectorAll('input[type="hidden"]');
    for (var i = 0; i < ocultos.length; i += 1) {
      var campo = ocultos[i];
      if (campo.name && campo.value) partes.push(encodeURIComponent(campo.name) + '=' + encodeURIComponent(campo.value));
    }
  }
  partes.push(encodeURIComponent(param) + '=' + encodeURIComponent(String(idUsuario)));
  return ruta + '?' + partes.join('&') + '#chat';
}

// Mientras se escribe, pide las coincidencias y las muestra debajo.
(function () {
  var bloque = document.getElementById('chat');
  if (!bloque) return;
  var campo = document.getElementById('buscar-chat');
  var caja = document.getElementById('resultado-buscar');
  if (!campo || !caja) return;

  var espera = 0;
  var pedido = 0;

  function pintar(personas) {
    if (!personas || personas.length === 0) {
      caja.innerHTML = '<p>No hay nadie con ese nombre.</p>';
      return;
    }
    var html = '<nav class="chats chats-iniciar" aria-label="Resultado de la búsqueda">';
    for (var i = 0; i < personas.length; i += 1) {
      var fila = personas[i];
      html +=
        '<a href="' + enlaceChat(bloque, fila.id_usuario) + '">' +
        '<span>' + escaparTexto(fila.nombre) + '</span>' +
        '<span class="iniciar-chat">Abrir</span></a>';
    }
    html += '</nav>';
    caja.innerHTML = html;
  }

  function filtrar() {
    var texto = campo.value.trim();
    pedido += 1;
    var este = pedido;
    if (texto === '') {
      caja.innerHTML = '';
      return;
    }
    fetch('/conversacion/buscar?q=' + encodeURIComponent(texto), {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' }
    })
      .then(function (res) {
        if (!res.ok) throw new Error('buscar');
        return res.json();
      })
      .then(function (data) {
        if (este !== pedido) return;
        pintar(data.personas || []);
      })
      .catch(function () {
        if (este !== pedido) return;
        caja.innerHTML = '<p>No se pudo buscar.</p>';
      });
  }

  campo.addEventListener('input', function () {
    window.clearTimeout(espera);
    espera = window.setTimeout(filtrar, 180);
  });

  var form = bloque.querySelector('.buscar-chat');
  if (form) {
    form.addEventListener('submit', function (evento) {
      evento.preventDefault();
      window.clearTimeout(espera);
      filtrar();
    });
  }
})();

// Si hay búsqueda, un chat abierto o un mensaje recibido sin abrir, baja hasta el chat.
(function () {
  var bloque = document.getElementById('chat');
  if (!bloque) return;
  var lista = document.getElementById('lista-chats-iniciados');
  if (
    location.hash === '#chat' ||
    bloque.querySelector('.chat-abierto') ||
    bloque.querySelector('.chats-iniciar') ||
    (lista && lista.getAttribute('data-hay-recibidos') === '1')
  ) {
    bloque.scrollIntoView({ block: 'start' });
  }
})();

// Si hay que confirmar o denegar un quitar, baja hasta esa decisión.
(function () {
  var bloque = document.getElementById('confirmar-sacar');
  if (!bloque) return;
  if (location.hash === '#confirmar-sacar' || bloque.innerHTML.trim() !== '') {
    bloque.scrollIntoView({ block: 'center' });
  }
})();

// Muestra de a 10 ítems y deja pasar de página. Si hay búsqueda, pagina solo las coincidencias.
function paginarLista(opciones) {
  var lista = document.getElementById(opciones.idLista);
  if (!lista) return;
  var selector = opciones.selector || ':scope > .ficha-item, :scope > tr';
  var porPagina = opciones.porPagina || 10;
  var campo = opciones.idBuscar ? document.getElementById(opciones.idBuscar) : null;
  var pagina = 1;

  var nav = document.createElement('nav');
  nav.className = 'paginas-lista';
  nav.setAttribute('aria-label', 'Páginas');
  nav.innerHTML =
    '<button type="button" data-dir="-1">Anterior</button>' +
    '<span data-estado></span>' +
    '<button type="button" data-dir="1">Siguiente</button>';
  lista.insertAdjacentElement('afterend', nav);

  var botones = nav.querySelectorAll('button');
  var estado = nav.querySelector('[data-estado]');

  function coincidentes() {
    var todos = lista.querySelectorAll(selector);
    var q = campo ? campo.value.trim().toLowerCase() : '';
    var out = [];
    for (var i = 0; i < todos.length; i += 1) {
      var item = todos[i];
      var nombre = (item.getAttribute('data-nombre') || item.textContent || '').toLowerCase();
      if (q !== '' && nombre.indexOf(q) === -1) {
        item.hidden = true;
        item.setAttribute('hidden', '');
        continue;
      }
      out.push(item);
    }
    return out;
  }

  function pintar() {
    var items = coincidentes();
    var total = items.length;
    var paginas = Math.max(1, Math.ceil(total / porPagina));
    if (pagina > paginas) pagina = paginas;
    if (pagina < 1) pagina = 1;
    var desde = (pagina - 1) * porPagina;
    var hasta = desde + porPagina;
    for (var i = 0; i < items.length; i += 1) {
      var fuera = i < desde || i >= hasta;
      items[i].hidden = fuera;
      if (fuera) items[i].setAttribute('hidden', '');
      else items[i].removeAttribute('hidden');
    }
    estado.textContent = total === 0 ? '0' : pagina + ' / ' + paginas;
    botones[0].disabled = pagina <= 1;
    botones[1].disabled = pagina >= paginas;
    nav.hidden = total <= porPagina;
  }

  botones[0].addEventListener('click', function () {
    pagina -= 1;
    pintar();
  });
  botones[1].addEventListener('click', function () {
    pagina += 1;
    pintar();
  });
  if (campo) {
    campo.addEventListener('input', function () {
      pagina = 1;
      pintar();
    });
  }
  pintar();
}

paginarLista({ idLista: 'lista-fichas', idBuscar: 'buscar-ficha', selector: ':scope > .ficha-item' });
paginarLista({ idLista: 'lista-entrenadores-fichas', selector: ':scope > .ficha-item' });
paginarLista({ idLista: 'lista-deben', selector: ':scope > tr' });
paginarLista({ idLista: 'lista-deben-entrenador', selector: ':scope > tr' });
paginarLista({ idLista: 'lista-clases-hoy', selector: ':scope > tr' });
paginarLista({ idLista: 'lista-horarios-hoy', selector: ':scope > tr' });
paginarLista({ idLista: 'lista-horarios-semana', selector: ':scope > tr' });
// Las pendientes vienen primero; se muestran de a 5 para no llenar la pantalla.
paginarLista({ idLista: 'lista-chats-iniciados', selector: ':scope > .chat-item', porPagina: 5 });

// Filtra una lista al escribir, muestra de a 10 y deja elegir la coincidencia.
function filtrarListaAlEscribir(idCampo, idSelect, porPagina) {
  var campo = document.getElementById(idCampo);
  var select = document.getElementById(idSelect);
  if (!campo || !select) return;
  var tamano = porPagina || 10;
  var pagina = 1;

  var todas = [];
  for (var i = 0; i < select.options.length; i += 1) {
    todas.push({
      value: select.options[i].value,
      texto: select.options[i].text
    });
  }

  var nav = document.createElement('nav');
  nav.className = 'paginas-lista';
  nav.setAttribute('aria-label', 'Páginas');
  nav.innerHTML =
    '<button type="button" data-dir="-1">Anterior</button>' +
    '<span data-estado></span>' +
    '<button type="button" data-dir="1">Siguiente</button>';
  select.insertAdjacentElement('afterend', nav);
  var botones = nav.querySelectorAll('button');
  var estado = nav.querySelector('[data-estado]');

  function filtradas() {
    var q = campo.value.trim().toLowerCase();
    var out = [];
    for (var i = 0; i < todas.length; i += 1) {
      var op = todas[i];
      if (op.value === '') continue;
      if (q !== '' && op.texto.toLowerCase().indexOf(q) === -1) continue;
      out.push(op);
    }
    return out;
  }

  function pintar() {
    var lista = filtradas();
    var total = lista.length;
    var paginas = Math.max(1, Math.ceil(total / tamano));
    if (pagina > paginas) pagina = paginas;
    if (pagina < 1) pagina = 1;
    var elegido = select.value;
    var desde = (pagina - 1) * tamano;
    var hasta = desde + tamano;
    select.innerHTML = '';
    var vacio = document.createElement('option');
    vacio.value = '';
    vacio.textContent = select.getAttribute('data-vacio') || 'Elegir';
    select.appendChild(vacio);
    for (var i = desde; i < hasta && i < lista.length; i += 1) {
      var option = document.createElement('option');
      option.value = lista[i].value;
      option.textContent = lista[i].texto;
      select.appendChild(option);
    }
    if (elegido) {
      for (var j = 0; j < select.options.length; j += 1) {
        if (select.options[j].value === elegido) {
          select.value = elegido;
          break;
        }
      }
    }
    if (!select.value && select.options.length === 2) select.selectedIndex = 1;
    estado.textContent = total === 0 ? '0' : pagina + ' / ' + paginas;
    botones[0].disabled = pagina <= 1;
    botones[1].disabled = pagina >= paginas;
    nav.hidden = total <= tamano;
  }

  function tomarElegido() {
    var op = select.options[select.selectedIndex];
    if (!op || op.value === '') return;
    campo.value = op.text;
  }

  botones[0].addEventListener('click', function () {
    pagina -= 1;
    pintar();
  });
  botones[1].addEventListener('click', function () {
    pagina += 1;
    pintar();
  });
  campo.addEventListener('input', function () {
    pagina = 1;
    pintar();
  });
  select.addEventListener('change', tomarElegido);
  pintar();
}

// En la rutina, un solo control: se escribe y se elige el ejercicio de la lista.
filtrarListaAlEscribir('buscar-ejercicio', 'id_ejercicio', 10);

// En el cobro, se escribe el nombre y quedan los practicantes que coinciden.
filtrarListaAlEscribir('buscar-practicante-cobro', 'id_practicante', 10);
