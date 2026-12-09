// Conversación del inicio y pantallas viejas de consulta.
const base = require('../config/base');
const fs = require('fs');
const paginas = require('../config/paginas');
const path = require('path');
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

// Arma la conversación: se busca el nombre, se inicia el chat y los iniciados se maximizan al tocarlos.
async function bloqueConversacion(yo, abierto, buscar, rutaMenu, rutaEnviar, rutaBorrar, extras) {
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
    '<h2>Chat</h2>' +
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
      [yo, '%' + textoBuscar + '%']
    );
    if (hallados.length === 0) {
      html += '<p>No hay nadie con ese nombre.</p>';
    } else {
      html += '<nav class="chats chats-iniciar" aria-label="Resultado de la búsqueda">';
      for (const fila of hallados) {
        const actual = fila.id_usuario === abierto ? ' aria-current="page"' : '';
        html +=
          '<a href="' + conExtra(fila.id_usuario) + '"' + actual + '>' +
          '<span>' + texto(fila.nombre) + '</span>' +
          '<span class="iniciar-chat">Iniciar</span></a>';
      }
      html += '</nav>';
    }
  }
  html += '</div>';

  const [iniciados] = await base.query(
    'SELECT u.id_usuario, u.nombre, MAX(m.fecha) AS ultimo FROM MENSAJE m ' +
    'JOIN USUARIO u ON u.id_usuario = IF(m.id_usuario_a = ?, m.id_usuario_b, m.id_usuario_a) ' +
    'WHERE m.id_usuario_a = ? OR m.id_usuario_b = ? ' +
    'GROUP BY u.id_usuario, u.nombre ORDER BY u.nombre',
    [yo, yo, yo]
  );
  const sugeridos = Array.isArray(extrasLimpios.sugeridos) ? extrasLimpios.sugeridos : [];
  const listaChats = [];
  for (const fila of sugeridos) {
    const id = Number(fila.id_usuario);
    if (!Number.isInteger(id) || id <= 0 || id === yo) continue;
    if (listaChats.some((item) => item.id_usuario === id)) continue;
    listaChats.push({ id_usuario: id, nombre: fila.nombre });
  }
  for (const fila of iniciados) {
    if (listaChats.some((item) => item.id_usuario === fila.id_usuario)) continue;
    listaChats.push({ id_usuario: fila.id_usuario, nombre: fila.nombre });
  }
  listaChats.sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es', { sensitivity: 'base' }));
  html += '<h3 class="chats-titulo">Chats iniciados</h3>';
  if (listaChats.length === 0) {
    html += '<p>Todavía no hay chats iniciados.</p>';
  } else {
    html += '<nav class="chats chats-lista" id="lista-chats-iniciados" aria-label="Chats iniciados">';
    for (const fila of listaChats) {
      const actual = fila.id_usuario === abierto ? ' aria-current="page"' : '';
      html +=
        '<a class="chat-item" href="' + conExtra(fila.id_usuario) + '"' + actual +
        ' data-nombre="' + String(fila.nombre).toLowerCase().replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;') + '">' +
        texto(fila.nombre) + '</a>';
    }
    html += '</nav>';
  }

  if (abierto > 0 && abierto !== yo) {
    const [persona] = await base.query(
      'SELECT id_usuario, nombre FROM USUARIO WHERE id_usuario = ?',
      [abierto]
    );
    if (persona.length === 0) {
      html += '<p>Esa persona no está.</p></section>';
      return html;
    }
    const [a, b] = parUsuarios(yo, abierto);
    const [mensajes] = await base.query(
      'SELECT m.id_mensaje, m.texto, ua.nombre AS autor FROM MENSAJE m ' +
      'JOIN USUARIO ua ON ua.id_usuario = m.id_autor ' +
      'WHERE m.id_usuario_a = ? AND m.id_usuario_b = ? ORDER BY m.fecha ASC, m.id_mensaje ASC',
      [a, b]
    );
    html += '<div class="chat-abierto"><p class="chat-titulo">' + texto(persona[0].nombre) + '</p>';
    for (const fila of mensajes) {
      html +=
        '<div class="charla"><div class="mensaje"><p class="quien">' + texto(fila.autor) + '</p><p>' + texto(fila.texto) + '</p>' +
        '<div class="acciones"><form method="post" action="' + rutaBorrar + '">' +
        ocultos +
        '<input type="hidden" name="' + nombreCampo + '" value="' + abierto + '">' +
        '<input type="hidden" name="id_mensaje" value="' + fila.id_mensaje + '">' +
        '<button class="borrar" type="submit">Borrar</button></form></div></div></div>';
    }
    html +=
      '<form method="post" action="' + rutaEnviar + '">' +
      ocultos +
      '<input type="hidden" name="' + nombreCampo + '" value="' + abierto + '">' +
      '<p><label for="texto-chat">Mensaje</label>' +
      '<input id="texto-chat" name="texto" type="text" maxlength="255" required></p>' +
      '<p class="pedir-semana"><button type="submit">Enviar</button></p></form></div>';
  }

  html += '</section>';
  return html;
}

module.exports = { bloqueConversacion };
