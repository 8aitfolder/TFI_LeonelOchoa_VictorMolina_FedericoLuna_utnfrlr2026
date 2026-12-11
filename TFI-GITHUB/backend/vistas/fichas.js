// Estado de practicantes y agenda de un entrenador, del lado administrador.
const base = require('../config/base');
const fs = require('fs');
const paginas = require('../config/paginas');
const path = require('path');
const { diaPedido, diasDeLaSemana, fraseHoras, horasPedidas, tipoDeTurno } = require('../comun/horarios');
const { texto } = require('../comun/html');

// Arma el día de un entrenador para que el administrador quite horas.
function calendarioFichasEntrenador(turnos, diaElegido, idEntrenador) {
  const dias = diasDeLaSemana();
  let diasHtml = '<nav class="dias" aria-label="Días de la semana">';
  for (const dia of dias) {
    const clase = dia[0] === diaElegido ? ' class="dia-elegido"' : '';
    diasHtml +=
      '<a href="/administrador/fichas.html?ver=entrenadores&id_entrenador=' + idEntrenador +
      '&dia=' + dia[0] + '"' + clase + '>' + dia[1] + '</a>';
  }
  diasHtml += '</nav>';

  const porHora = new Map();
  for (const fila of turnos) {
    if (fila.dia !== diaElegido) continue;
    porHora.set(String(fila.hora).slice(0, 5), fila);
  }

  let hayTurno = false;
  let horas = '<div class="dia-horas">';
  for (let hora = 0; hora < 24; hora += 1) {
    const marca = String(hora).padStart(2, '0') + ':00';
    const fila = porHora.get(marca);
    horas += '<div class="hora-fila"><div class="hora-marca">' + marca + '</div><div class="hora-opciones">';
    if (!fila) {
      horas += '<p class="hora-vacia">Sin turno</p>';
    } else {
      hayTurno = true;
      const lugares = fila.cupo - fila.aceptadas;
      horas +=
        '<label class="hora-en-agenda">' +
        '<input type="checkbox" name="sacar_hora" value="' + marca + '">' +
        '<span>' + tipoDeTurno(fila.tipo) + '</span>' +
        '<span>Cupo ' + fila.cupo + ' · ' + fila.aceptadas + ' · ' + (lugares < 0 ? 0 : lugares) + '</span></label>';
    }
    horas += '</div></div>';
  }
  horas += '</div>';

  if (!hayTurno) {
    return diasHtml + horas;
  }
  return diasHtml +
    '<form method="get" action="/administrador/fichas.html#confirmar-sacar">' +
    '<input type="hidden" name="ver" value="entrenadores">' +
    '<input type="hidden" name="id_entrenador" value="' + idEntrenador + '">' +
    '<input type="hidden" name="dia" value="' + diaElegido + '">' +
    '<input type="hidden" name="sacar" value="1">' +
    horas +
    '<div class="agenda-acciones"><button type="submit">Quitar</button></div></form>';
}

// Lista practicantes o la agenda de un entrenador, según lo que pidió la pantalla.
async function paginaFichas(req, res, aviso) {
  let pagina = fs.readFileSync(path.join(paginas, 'administrador', 'fichas.html'), 'utf8');
  const verPedido = String(req.query.ver || 'practicantes');
  const ver = verPedido === 'entrenadores' || verPedido === 'administradores' ? verPedido : 'practicantes';
  const diaElegido = diaPedido(req.query.dia);
  const idEntrenadorPedido = Number(req.query.id_entrenador);

  let tabs =
    '<nav class="dias" aria-label="Fichas">' +
    '<a href="/administrador/fichas.html?ver=practicantes"' +
    (ver === 'practicantes' ? ' class="dia-elegido"' : '') + '>Practicantes</a>' +
    '<a href="/administrador/fichas.html?ver=entrenadores"' +
    (ver === 'entrenadores' ? ' class="dia-elegido"' : '') + '>Entrenadores</a>' +
    '<a href="/administrador/fichas.html?ver=administradores"' +
    (ver === 'administradores' ? ' class="dia-elegido"' : '') + '>Administradores</a>' +
    '</nav>';

  let contenido = '';
  let confirmar = '';

  if (ver === 'practicantes') {
    const [practicantes] = await base.query(
      'SELECT p.id_practicante, u.nombre, p.estado, EXISTS (' +
      'SELECT 1 FROM MOVIMIENTO m WHERE m.id_practicante = p.id_practicante AND m.tipo = \'cobro\' AND m.monto > 0 ' +
      'AND m.fecha >= DATE_FORMAT(CURDATE(), \'%Y-%m-01\') ' +
      'AND m.fecha < DATE_ADD(DATE_FORMAT(CURDATE(), \'%Y-%m-01\'), INTERVAL 1 MONTH)) AS cuota_al_dia ' +
      'FROM PRACTICANTE p JOIN USUARIO u ON u.id_usuario = p.id_usuario ORDER BY u.nombre'
    );
    const [turnosAceptados] = await base.query(
      'SELECT s.id_practicante, t.dia, TIME_FORMAT(t.hora, \'%H:%i\') AS hora FROM SOLICITUD s ' +
      'JOIN TURNO t ON t.id_turno = s.id_turno WHERE s.estado IN (\'aceptada\', \'baja_pedida\') ORDER BY t.dia, t.hora'
    );
    contenido =
      '<p class="ficha-buscar"><label for="buscar-ficha">Buscar por nombre</label>' +
      '<input id="buscar-ficha" type="search" maxlength="80" autocomplete="off"></p>' +
      '<div class="ficha-lista" id="lista-fichas">';
    for (const fila of practicantes) {
      const turnos = turnosAceptados
        .filter((t) => t.id_practicante === fila.id_practicante)
        .map((t) => texto(t.dia) + ' ' + texto(t.hora))
        .join(' · ');
      contenido +=
        '<article class="ficha-item" data-nombre="' +
        String(fila.nombre).toLowerCase().replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;') +
        '">' +
        '<p class="ficha-nombre">' + texto(fila.nombre) + '</p>' +
        '<p class="ficha-dato">' + texto(fila.estado) + ' · Cuota ' + (fila.cuota_al_dia ? 'sí' : 'no') + '</p>' +
        '<p class="ficha-dato">' + (turnos || 'Sin turno aceptado') + '</p>' +
        '<form method="post" action="/administrador/fichas/estado">' +
        '<input type="hidden" name="id_practicante" value="' + fila.id_practicante + '">' +
        '<input type="hidden" name="estado" value="' + (fila.estado === 'activo' ? 'inactivo' : 'activo') + '">' +
        '<button type="submit">' + (fila.estado === 'activo' ? 'Dar de baja' : 'Activar') + '</button></form></article>';
    }
    if (practicantes.length === 0) contenido += '<p>No hay practicantes.</p>';
    contenido += '</div>';
  } else if (ver === 'administradores') {
    const [admins] = await base.query(
      'SELECT id_usuario, nombre, estado FROM USUARIO WHERE rol = \'administrador\' ORDER BY nombre'
    );
    contenido =
      '<p class="ficha-buscar"><label for="buscar-ficha">Buscar por nombre</label>' +
      '<input id="buscar-ficha" type="search" maxlength="80" autocomplete="off"></p>' +
      '<div class="ficha-lista" id="lista-fichas">';
    for (const fila of admins) {
      contenido +=
        '<article class="ficha-item" data-nombre="' +
        String(fila.nombre).toLowerCase().replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;') +
        '">' +
        '<p class="ficha-nombre">' + texto(fila.nombre) + '</p>' +
        '<p class="ficha-dato">' + texto(fila.estado) + '</p>' +
        '<form method="post" action="/administrador/fichas/cuenta">' +
        '<input type="hidden" name="id_usuario" value="' + fila.id_usuario + '">' +
        '<input type="hidden" name="estado" value="' + (fila.estado === 'activo' ? 'inactivo' : 'activo') + '">' +
        '<input type="hidden" name="ver" value="administradores">' +
        '<button type="submit">' + (fila.estado === 'activo' ? 'Dar de baja' : 'Activar') + '</button></form></article>';
    }
    if (admins.length === 0) contenido += '<p>No hay administradores.</p>';
    contenido += '</div>';
  } else {
    const [entrenadores] = await base.query(
      'SELECT e.id_entrenador, e.id_usuario, u.nombre, u.estado, ' +
      '(SELECT COUNT(*) FROM PRACTICANTE p WHERE p.id_entrenador = e.id_entrenador) AS a_cargo, ' +
      '(SELECT COUNT(*) FROM TURNO t WHERE t.id_entrenador = e.id_entrenador) AS horarios ' +
      'FROM ENTRENADOR e JOIN USUARIO u ON u.id_usuario = e.id_usuario ORDER BY u.nombre'
    );
    const idEntrenador = entrenadores.some((fila) => fila.id_entrenador === idEntrenadorPedido)
      ? idEntrenadorPedido
      : 0;
    let lista =
      '<nav class="dias" aria-label="Entrenadores">';
    for (const fila of entrenadores) {
      const clase = fila.id_entrenador === idEntrenador ? ' class="dia-elegido"' : '';
      lista +=
        '<a href="/administrador/fichas.html?ver=entrenadores&id_entrenador=' + fila.id_entrenador + '"' + clase + '>' +
        texto(fila.nombre) + '</a>';
    }
    lista += '</nav>';
    if (entrenadores.length === 0) {
      contenido = lista + '<p>No hay entrenadores.</p>';
    } else if (idEntrenador === 0) {
      contenido = lista + '<div class="ficha-lista" id="lista-entrenadores-fichas">';
      for (const fila of entrenadores) {
        contenido +=
          '<article class="ficha-item">' +
          '<p class="ficha-nombre">' + texto(fila.nombre) + '</p>' +
          '<p class="ficha-dato">' + texto(fila.estado) + ' · ' + fila.horarios + ' horarios · ' + fila.a_cargo + ' a cargo</p>' +
          '<form method="get" action="/administrador/fichas.html">' +
          '<input type="hidden" name="ver" value="entrenadores">' +
          '<input type="hidden" name="id_entrenador" value="' + fila.id_entrenador + '">' +
          '<button type="submit">Ver agenda</button></form>' +
          '<form method="post" action="/administrador/fichas/cuenta">' +
          '<input type="hidden" name="id_usuario" value="' + fila.id_usuario + '">' +
          '<input type="hidden" name="estado" value="' + (fila.estado === 'activo' ? 'inactivo' : 'activo') + '">' +
          '<input type="hidden" name="ver" value="entrenadores">' +
          '<button type="submit">' + (fila.estado === 'activo' ? 'Dar de baja' : 'Activar') + '</button></form></article>';
      }
      contenido += '</div>';
    } else {
      const elegido = entrenadores.find((fila) => fila.id_entrenador === idEntrenador);
      const [turnos] = await base.query(
        'SELECT t.dia, TIME_FORMAT(t.hora, \'%H:%i\') AS hora, t.cupo, t.tipo, ' +
        '(SELECT COUNT(*) FROM SOLICITUD s WHERE s.id_turno = t.id_turno AND s.estado IN (\'aceptada\', \'baja_pedida\')) AS aceptadas ' +
        'FROM TURNO t WHERE t.id_entrenador = ? ORDER BY t.hora',
        [idEntrenador]
      );
      contenido =
        lista +
        '<p class="ficha-dato">' + texto(elegido.nombre) + ' · ' + elegido.a_cargo + ' a cargo</p>' +
        calendarioFichasEntrenador(turnos, diaElegido, idEntrenador);

      if (req.query.sacar === '1') {
        const horas = horasPedidas(req.query.sacar_hora);
        if (!horas || horas.length === 0) {
          aviso = aviso || 'Elegí al menos una hora.';
        } else {
          let ocultos =
            '<input type="hidden" name="confirmar" value="si">' +
            '<input type="hidden" name="id_entrenador" value="' + idEntrenador + '">' +
            '<input type="hidden" name="dia" value="' + texto(diaElegido) + '">';
          for (const hora of horas) {
            ocultos += '<input type="hidden" name="sacar_hora" value="' + texto(hora) + '">';
          }
          confirmar =
            '<div class="confirmar-accion">' +
            '<p>¿Quitás ' + texto(fraseHoras(diaElegido, horas)) + ' de ' + texto(elegido.nombre) + '?</p>' +
            '<div class="agenda-acciones">' +
            '<form method="post" action="/administrador/fichas/turno">' + ocultos +
            '<button type="submit">Confirmar</button></form>' +
            '<form method="get" action="/administrador/fichas.html">' +
            '<input type="hidden" name="ver" value="entrenadores">' +
            '<input type="hidden" name="id_entrenador" value="' + idEntrenador + '">' +
            '<input type="hidden" name="dia" value="' + texto(diaElegido) + '">' +
            '<button type="submit">Volver</button></form></div></div>';
        }
      }
    }
  }

  pagina = pagina.replace(
    '<div id="fichas-vista"></div>',
    () => '<div id="fichas-vista">' + tabs + contenido + '</div>'
  );
  pagina = pagina.replace('<div id="confirmar-sacar"></div>', '<div id="confirmar-sacar">' + confirmar + '</div>');
  res.send(pagina.replace('<p id="aviso"></p>', '<p id="aviso">' + texto(aviso || '') + '</p>'));
}

module.exports = { paginaFichas };
