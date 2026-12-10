// Conversación del inicio y pantallas viejas de consulta.
const base = require('../config/base');
const fs = require('fs');
const paginas = require('../config/paginas');
const path = require('path');
const { leidosDe, marcarLeido } = require('../comun/conversacionVista');
const { entrenadorDeSesion } = require('../comun/entrenador');
const { texto } = require('../comun/html');
const { parUsuarios } = require('../comun/parUsuarios');

// Muestra las preguntas y respuestas del practicante de la sesión.
async function paginaConsultaPracticante(req, res, aviso) {
  let pagina = fs.readFileSync(
    path.join(paginas, 'practicante', 'consulta.html'),
    'utf8'
  );

  // Lee únicamente las consultas del practicante que inició sesión.
  const [consultas] = await base.query(`
    SELECT
      c.id_consulta,
      c.pregunta,
      c.respuesta
    FROM CONSULTA c
    JOIN PRACTICANTE p ON p.id_practicante = c.id_practicante
    WHERE p.id_usuario = ?
    ORDER BY c.id_consulta DESC
  `, [req.session.id_usuario]);

  let filas = '';

  // Muestra cada pregunta junto con su respuesta, si existe.
  for (const consulta of consultas) {
    const respuesta = consulta.respuesta
      ? texto(consulta.respuesta)
      : 'Pendiente de respuesta';

    filas +=
      '<tr>' +
        '<td>' + texto(consulta.pregunta) + '</td>' +
        '<td>' + respuesta + '</td>' +
      '</tr>';
  }

  if (consultas.length === 0) {
    filas = '<tr><td colspan="2">No hay consultas realizadas.</td></tr>';
  }

  pagina = pagina.replace(
    '<tbody id="lista-consultas"></tbody>',
    () => '<tbody id="lista-consultas">' + filas + '</tbody>'
  );

  res.send(pagina.replace(
    '<p id="aviso"></p>',
    () => '<p id="aviso">' + texto(aviso) + '</p>'
  ));
}

// Arma las preguntas de este entrenador, con el campo de respuesta en cada fila.
async function paginaConsultas(req, res, aviso) {
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  const [consultas] = await base.query(
    'SELECT id_consulta, pregunta, respuesta FROM CONSULTA WHERE id_entrenador = ? ORDER BY id_consulta DESC',
    [idEntrenador]
  );
  let filas = '';
  for (const fila of consultas) {
    const valor = texto(fila.respuesta || '').replace(/"/g, '&quot;');
    filas +=
      '<tr>' +
      '<td>' + texto(fila.pregunta) + '</td>' +
      '<td><form method="post" action="/entrenador/consultas">' +
      '<input type="hidden" name="id_consulta" value="' + fila.id_consulta + '">' +
      '<input name="respuesta" maxlength="255" value="' + valor + '">' +
      '<button type="submit">Guardar</button></form></td>' +
      '</tr>';
  }
  if (consultas.length === 0) {
    filas = '<tr><td colspan="2">No hay consultas.</td></tr>';
  }
  let pagina = fs.readFileSync(path.join(paginas, 'entrenador', 'consultas.html'), 'utf8');
  pagina = pagina.replace('<tbody id="lista-consultas"></tbody>', '<tbody id="lista-consultas">' + filas + '</tbody>');
  res.send(pagina.replace('<p id="aviso"></p>', '<p id="aviso">' + texto(aviso) + '</p>'));
}

// Recorta la vista previa del último mensaje para la lista.
function vistaMensaje(valor) {
  const limpio = String(valor || '').replace(/\s+/g, ' ').trim();
  if (limpio === '') return '';
  return limpio.length > 80 ? limpio.slice(0, 77) + '…' : limpio;
}

// Ícono de carta a la derecha del nombre: alguien te escribió y no respondiste.
function iconoMensajeNuevo() {
  return (
    '<span class="chat-aviso" title="Mensaje sin responder" aria-label="Mensaje sin responder">' +
    '<svg class="chat-ico-nuevo" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
    '<path fill="currentColor" d="M2 6.5A2.5 2.5 0 0 1 4.5 4h15A2.5 2.5 0 0 1 22 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-15A2.5 2.5 0 0 1 2 17.5v-11z"/>' +
    '<path fill="none" stroke="rgba(0,0,0,0.55)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" d="M3.2 7.2 12 13.2l8.8-6"/>' +
    '</svg></span>'
  );
}

// Arma la conversación: se busca el nombre, se abre el hilo y la lista muestra lo recibido.
async function bloqueConversacion(yo, abierto, buscar, rutaMenu, rutaEnviar, rutaBorrar, extras) {
  const idSesion = Number(yo);
  const idAbierto = Number(abierto) > 0 ? Number(abierto) : 0;
  const extrasLimpios = extras || {};
  const queryExtra = Object.keys(extrasLimpios)
    .filter((clave) => Number(extrasLimpios[clave]) > 0)
    .map((clave) => clave + '=' + Number(extrasLimpios[clave]))
    .join('&');
  const ancla = '#chat';
  const conExtra = (idChat) => {
    const partes = [];
    if (queryExtra) partes.push(queryExtra);
    if (idChat > 0) partes.push('chat=' + idChat);
    return rutaMenu + (partes.length === 0 ? ancla : '?' + partes.join('&') + ancla);
  };
  const ocultos = Object.keys(extrasLimpios)
    .filter((clave) => Number(extrasLimpios[clave]) > 0)
    .map((clave) => '<input type="hidden" name="' + clave + '" value="' + Number(extrasLimpios[clave]) + '">')
    .join('');
  const nombreCampo = 'id_usuario';

  let html =
    '<section id="chat" data-ruta-menu="' + texto(rutaMenu) + '" data-param-chat="chat">' +
    '<h2>Conversación</h2>' +
    '<form class="buscar-chat" method="get" action="' + rutaMenu + ancla + '" autocomplete="off">' +
    ocultos +
    '<p><label for="buscar-chat">Buscar por nombre</label>' +
    '<input id="buscar-chat" name="buscar" type="search" maxlength="120" value="' + texto(buscar) + '" autocomplete="off"></p>' +
    '</form>' +
    '<div id="resultado-buscar">';

  const textoBuscar = String(buscar || '').trim();
  if (textoBuscar !== '') {
    const [hallados] = await base.query(
      'SELECT id_usuario, nombre FROM USUARIO WHERE id_usuario <> ? AND nombre LIKE ? ORDER BY nombre LIMIT 20',
      [idSesion, '%' + textoBuscar + '%']
    );
    if (hallados.length === 0) {
      html += '<p>No hay nadie con ese nombre.</p>';
    } else {
      html += '<nav class="chats chats-iniciar" aria-label="Resultado de la búsqueda">';
      for (const fila of hallados) {
        const actual = Number(fila.id_usuario) === idAbierto ? ' aria-current="page"' : '';
        html +=
          '<a href="' + conExtra(fila.id_usuario) + '"' + actual + '>' +
          '<span>' + texto(fila.nombre) + '</span>' +
          '<span class="iniciar-chat">Abrir</span></a>';
      }
      html += '</nav>';
    }
  }
  html += '</div>';

  // Último mensaje de cada conversación donde participa la sesión (enviados o recibidos).
  const [iniciados] = await base.query(
    'SELECT u.id_usuario, u.nombre, pares.id_ultimo, ult.fecha AS ultimo, ult.texto AS ultimo_texto, ult.id_autor AS ultimo_autor ' +
    'FROM (' +
    'SELECT IF(m.id_usuario_a = ?, m.id_usuario_b, m.id_usuario_a) AS id_otro, MAX(m.id_mensaje) AS id_ultimo ' +
    'FROM MENSAJE m WHERE m.id_usuario_a = ? OR m.id_usuario_b = ? GROUP BY id_otro' +
    ') pares ' +
    'JOIN MENSAJE ult ON ult.id_mensaje = pares.id_ultimo ' +
    'JOIN USUARIO u ON u.id_usuario = pares.id_otro',
    [idSesion, idSesion, idSesion]
  );
  const sugeridos = Array.isArray(extrasLimpios.sugeridos) ? extrasLimpios.sugeridos : [];
  const porId = new Map();
  for (const fila of sugeridos) {
    const id = Number(fila.id_usuario);
    if (!Number.isInteger(id) || id <= 0 || id === idSesion) continue;
    porId.set(id, {
      id_usuario: id,
      nombre: fila.nombre,
      ultimo: null,
      ultimo_texto: '',
      ultimo_autor: 0,
      id_ultimo: 0
    });
  }
  for (const fila of iniciados) {
    const id = Number(fila.id_usuario);
    const autor = Number(fila.ultimo_autor) || 0;
    porId.set(id, {
      id_usuario: id,
      nombre: fila.nombre,
      ultimo: fila.ultimo,
      ultimo_texto: fila.ultimo_texto || '',
      ultimo_autor: autor,
      id_ultimo: Number(fila.id_ultimo) || 0
    });
  }
  // Al abrir un hilo, se guarda en la base hasta qué mensaje se leyó (sigue tras cerrar sesión).
  if (idAbierto > 0 && porId.has(idAbierto)) {
    await marcarLeido(idSesion, idAbierto, Number(porId.get(idAbierto).id_ultimo) || 0);
  }
  const vistos = await leidosDe(idSesion);
  // Pendiente solo si el otro escribió y todavía no se abrió ese mensaje.
  for (const item of porId.values()) {
    const deOtro = item.ultimo_autor > 0 && item.ultimo_autor !== idSesion;
    const vistoHasta = Number(vistos[String(item.id_usuario)]) || 0;
    item.sin_responder = deOtro && item.id_ultimo > vistoHasta;
  }
  const listaChats = Array.from(porId.values());
  // Primero los no respondidos; después por el mensaje más reciente; al final por nombre.
  listaChats.sort((a, b) => {
    if (a.sin_responder !== b.sin_responder) return a.sin_responder ? -1 : 1;
    const idA = Number(a.id_ultimo) || 0;
    const idB = Number(b.id_ultimo) || 0;
    if (idA !== idB) return idB - idA;
    const ta = a.ultimo ? new Date(a.ultimo).getTime() : 0;
    const tb = b.ultimo ? new Date(b.ultimo).getTime() : 0;
    if (ta !== tb) return tb - ta;
    return String(a.nombre).localeCompare(String(b.nombre), 'es', { sensitivity: 'base' });
  });

  const haySinResponder = listaChats.some((fila) => fila.sin_responder);
  html += '<h3 class="chats-titulo">Conversaciones</h3>';
  if (listaChats.length === 0) {
    html += '<p>Todavía no hay conversaciones.</p>';
  } else {
    html +=
      '<nav class="chats chats-lista" id="lista-chats-iniciados" aria-label="Conversaciones"' +
      (haySinResponder ? ' data-hay-recibidos="1"' : '') +
      '>';
    for (const fila of listaChats) {
      const actual = fila.id_usuario === idAbierto ? ' aria-current="page"' : '';
      const clases = 'chat-item' + (fila.sin_responder ? ' chat-pendiente chat-con-recibido' : '');
      const vista = vistaMensaje(fila.ultimo_texto);
      html +=
        '<a class="' + clases + '" href="' + conExtra(fila.id_usuario) + '"' + actual +
        ' data-nombre="' + String(fila.nombre).toLowerCase().replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;') + '">' +
        '<span class="chat-linea">' +
        '<span class="chat-nombre">' + texto(fila.nombre) + '</span>' +
        (fila.sin_responder ? iconoMensajeNuevo() : '<span class="chat-aviso-vacio" aria-hidden="true"></span>') +
        '</span>' +
        (vista !== '' ? '<span class="chat-vista">' + texto(vista) + '</span>' : '') +
        '</a>';
    }
    html += '</nav>';
  }

  if (idAbierto > 0 && idAbierto !== idSesion) {
    const [persona] = await base.query(
      'SELECT id_usuario, nombre FROM USUARIO WHERE id_usuario = ?',
      [idAbierto]
    );
    if (persona.length === 0) {
      html += '<p>Esa persona no está.</p></section>';
      return html;
    }
    const [a, b] = parUsuarios(idSesion, idAbierto);
    const [mensajes] = await base.query(
      'SELECT m.id_mensaje, m.id_autor, m.texto, ua.nombre AS autor FROM MENSAJE m ' +
      'JOIN USUARIO ua ON ua.id_usuario = m.id_autor ' +
      'WHERE m.id_usuario_a = ? AND m.id_usuario_b = ? ORDER BY m.fecha ASC, m.id_mensaje ASC',
      [a, b]
    );
    html += '<div class="chat-abierto"><p class="chat-titulo">' + texto(persona[0].nombre) + '</p>';
    for (const fila of mensajes) {
      const propio = Number(fila.id_autor) === idSesion;
      const clase = propio ? 'mensaje mensaje-propio' : 'mensaje mensaje-ajeno';
      html +=
        '<div class="charla"><div class="' + clase + '"><p class="quien">' + texto(fila.autor) + '</p><p>' + texto(fila.texto) + '</p>' +
        '<div class="acciones"><form method="post" action="' + rutaBorrar + '">' +
        ocultos +
        '<input type="hidden" name="' + nombreCampo + '" value="' + idAbierto + '">' +
        '<input type="hidden" name="id_mensaje" value="' + fila.id_mensaje + '">' +
        '<button class="borrar" type="submit">Borrar</button></form></div></div></div>';
    }
    html +=
      '<form method="post" action="' + rutaEnviar + '">' +
      ocultos +
      '<input type="hidden" name="' + nombreCampo + '" value="' + idAbierto + '">' +
      '<p><label for="texto-chat">Mensaje</label>' +
      '<input id="texto-chat" name="texto" type="text" maxlength="255" required></p>' +
      '<p class="pedir-semana"><button type="submit">Enviar</button></p></form></div>';
  }

  html += '</section>';
  return html;
}

module.exports = { bloqueConversacion };
