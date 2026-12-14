// Grilla de turnos del practicante: pedir, baja y recuperación.
const fs = require('fs');
const paginas = require('../config/paginas');
const path = require('path');
const { diaDeHoy } = require('../comun/fechas');
const { diaPedido, diasDeLaSemana, tipoDeTurno } = require('../comun/horarios');
const { texto } = require('../comun/html');
const {
  listarFijosHoy,
  listarHorasOcupadasHoy,
  listarPedidosPracticante,
  listarRecuperacionesHoy,
  listarTurnosDisponibles,
  listarTurnosMasTarde
} = require('./consultas');

// Arma el día elegido, de 00:00 a 23:00. El horario que se puede pedir queda marcado.
function calendarioDeHorarios(turnos, diaElegido) {
  if (turnos.length === 0) {
    return '<p>No hay turnos disponibles.</p>';
  }

  const dias = diasDeLaSemana();
  let diasHtml = '<nav class="dias" aria-label="Días de la semana">';
  for (const dia of dias) {
    const clase = dia[0] === diaElegido ? ' class="dia-elegido"' : '';
    diasHtml += '<a href="/practicante/horarios.html?dia=' + dia[0] + '"' + clase + '>' + dia[1] + '</a>';
  }
  diasHtml += '</nav>';

  const grupos = new Map();
  let hayLibre = false;
  for (const fila of turnos) {
    if (fila.dia !== diaElegido) continue;
    const clave = String(fila.hora).slice(0, 2);
    if (!grupos.has(clave)) grupos.set(clave, []);
    grupos.get(clave).push(fila);
  }

  let horas = '<div class="dia-horas">';
  for (let hora = 0; hora < 24; hora += 1) {
    const marca = String(hora).padStart(2, '0');
    const lista = grupos.get(marca) || [];
    horas += '<div class="hora-fila"><div class="hora-marca">' + marca + ':00</div><div class="hora-opciones">';
    if (lista.length === 0) {
      horas += '<p class="hora-vacia">Sin horario</p>';
    } else {
      for (const fila of lista) {
        const detalle = texto(fila.hora) + ' · ' + tipoDeTurno(fila.tipo) + ' · ' + Number(fila.lugares);
        if (Number(fila.solicitado)) {
          horas += '<p class="hora-pedida">' + texto(fila.entrenador) + '<span>' + detalle + ' · Ya pedido</span></p>';
        } else if (Number(fila.ocupado)) {
          horas += '<p class="hora-tomada">' + texto(fila.entrenador) + '<span>' + detalle + ' · Ya tenés esta hora</span></p>';
        } else {
          hayLibre = true;
          horas +=
            '<label class="hora-libre">' +
            '<input type="checkbox" name="id_turno" value="' + fila.id_turno + '">' +
            '<span>' + texto(fila.entrenador) + '</span>' +
            '<span>' + detalle + '</span>' +
            '</label>';
        }
      }
    }
    horas += '</div></div>';
  }
  horas += '</div>';

  if (!hayLibre) {
    return diasHtml + '<p>Elegí el día y mirá las horas.</p>' + horas;
  }
  return diasHtml +
    '<p>Marcá los horarios de este día y pedilos.</p>' +
    '<form method="post" action="/practicante/horarios">' +
    '<input type="hidden" name="dia" value="' + diaElegido + '">' +
    horas +
    '<p class="pedir-semana"><button type="submit">Pedir</button></p>' +
    '</form>';
}

// Muestra los turnos y pedidos del practicante de la sesión.
async function paginaHorariosPracticante(req, res, aviso) {
  let pagina = fs.readFileSync(
    path.join(paginas, 'practicante', 'horarios.html'),
    'utf8'
  );

  const turnos = await listarTurnosDisponibles(req.session.id_usuario);
  const pedidos = await listarPedidosPracticante(req.session.id_usuario);

  const confirmarBaja = Number(req.query.confirmar_baja);
  let confirmarHtml = '';
  if (Number.isInteger(confirmarBaja) && confirmarBaja > 0) {
    const pedido = pedidos.find((fila) => fila.id_solicitud === confirmarBaja && fila.estado === 'aceptada');
    if (pedido) {
      confirmarHtml =
        '<p>¿Pedís la baja de ' + texto(pedido.dia) + ' ' + texto(pedido.hora) + '?</p>' +
        '<form method="post" action="/practicante/horarios/baja">' +
        '<input type="hidden" name="id_solicitud" value="' + pedido.id_solicitud + '">' +
        '<input type="hidden" name="dia" value="' + texto(pedido.dia) + '">' +
        '<input type="hidden" name="confirmar" value="si">' +
        '<button type="submit">Confirmar</button></form>' +
        '<form method="get" action="/practicante/horarios.html">' +
        '<input type="hidden" name="dia" value="' + texto(pedido.dia) + '">' +
        '<button type="submit">Volver</button></form>';
    }
  }

  let filasPedidos = '';
  for (const fila of pedidos) {
    let estado = fila.estado;
    if (estado === 'baja_pedida') estado = 'baja pedida';
    let baja = '';
    if (fila.estado === 'aceptada') {
      baja =
        '<form method="get" action="/practicante/horarios.html">' +
        '<input type="hidden" name="dia" value="' + texto(fila.dia) + '">' +
        '<input type="hidden" name="confirmar_baja" value="' + fila.id_solicitud + '">' +
        '<button type="submit">Pedir baja</button></form>';
    } else if (fila.estado === 'baja_pedida') {
      baja = 'Esperando';
    }
    filasPedidos +=
      '<tr>' +
        '<td>' + texto(fila.dia) + '</td>' +
        '<td>' + texto(fila.hora) + '</td>' +
        '<td>' + texto(fila.entrenador) + '</td>' +
        '<td>' + texto(estado) + '</td>' +
        '<td>' + baja + '</td>' +
      '</tr>';
  }

  if (pedidos.length === 0) {
    filasPedidos = '<tr><td colspan="5">No hay solicitudes realizadas.</td></tr>';
  }

  const diaElegido = diaPedido(req.query.dia);
  pagina = pagina.replace(
    '<div id="semana"></div>',
    () => '<div id="semana">' + calendarioDeHorarios(turnos, diaElegido) + '</div>'
  );

  pagina = pagina.replace(
    '<div id="confirmar-baja"></div>',
    '<div id="confirmar-baja">' + confirmarHtml + '</div>'
  );

  pagina = pagina.replace(
    '<tbody id="lista-pedidos"></tbody>',
    () => '<tbody id="lista-pedidos">' + filasPedidos + '</tbody>'
  );

  const dia = diaDeHoy();
  const fijosHoy = await listarFijosHoy(req.session.id_usuario, dia);
  const yaHoy = await listarRecuperacionesHoy(req.session.id_usuario);
  const ocupadasHoy = await listarHorasOcupadasHoy(req.session.id_usuario, dia);
  const tomadas = new Set(ocupadasHoy.map((fila) => fila.hora));
  let hoyHtml = '<p>Hoy no te toca un horario.</p>';
  if (fijosHoy.length > 0) {
    hoyHtml = '';
    for (const fijo of fijosHoy) {
      const hecho = yaHoy.find((fila) => fila.id_turno === fijo.id_turno);
      if (hecho) {
        hoyHtml += '<p>' + texto(fijo.hora) + ' pasa a las ' + texto(hecho.hora) + '. ' + texto(hecho.motivo) + '</p>';
        continue;
      }
      const despues = await listarTurnosMasTarde(fijo.id_turno);
      const libres = despues.filter((fila) => fila.cupo - fila.aceptadas + Number(fila.se_van) - Number(fila.llegan) > 0 && !tomadas.has(fila.hora));
      if (libres.length === 0) {
        hoyHtml += '<p>' + texto(fijo.hora) + '. No hay un horario más tarde.</p>';
        continue;
      }
      let opciones = '';
      for (const fila of libres) {
        opciones += '<option value="' + fila.id_turno + '">' + texto(fila.hora) + '</option>';
      }
      hoyHtml +=
        '<form method="post" action="/practicante/recuperacion">' +
        '<input type="hidden" name="id_turno" value="' + fijo.id_turno + '">' +
        '<p>' + texto(fijo.hora) + '. ' + texto(fijo.entrenador) + '</p>' +
        '<p><label for="motivo-' + fijo.id_turno + '">Motivo</label>' +
        '<input id="motivo-' + fijo.id_turno + '" name="motivo" type="text" maxlength="255" required></p>' +
        '<p><label for="hora-' + fijo.id_turno + '">Horario</label>' +
        '<select id="hora-' + fijo.id_turno + '" name="id_turno_recuperacion">' + opciones + '</select></p>' +
        '<button type="submit">Recuperar</button></form>';
    }
  }

  pagina = pagina.replace('<div id="hoy"></div>', '<div id="hoy">' + hoyHtml + '</div>');

  res.send(pagina.replace(
    '<p id="aviso"></p>',
    () => '<p id="aviso">' + texto(aviso) + '</p>'
  ));
}

module.exports = { paginaHorariosPracticante };
