// Grilla del día: marcar horas para guardar o sacar.
const base = require('../config/base');
const fs = require('fs');
const paginas = require('../config/paginas');
const path = require('path');
const { entrenadorDeSesion } = require('../comun/entrenador');
const { diaPedido, diasDeLaSemana, fraseHoras, horasPedidas, tipoDeTurno } = require('../comun/horarios');
const { texto } = require('../comun/html');

// Arma el día elegido, de 00:00 a 23:00. Sin turno se marca para guardar; con turno, para sacar.
function calendarioDeAgenda(turnos, diaElegido) {
  const dias = diasDeLaSemana();
  let diasHtml = '<nav class="dias" aria-label="Días de la semana">';
  for (const dia of dias) {
    const clase = dia[0] === diaElegido ? ' class="dia-elegido"' : '';
    diasHtml += '<a href="/entrenador/agenda.html?dia=' + dia[0] + '"' + clase + '>' + dia[1] + '</a>';
  }
  diasHtml += '</nav>';

  const porHora = new Map();
  for (const fila of turnos) {
    if (fila.dia !== diaElegido) continue;
    porHora.set(String(fila.hora).slice(0, 5), fila);
  }

  let horas = '<div class="dia-horas">';
  for (let hora = 0; hora < 24; hora += 1) {
    const marca = String(hora).padStart(2, '0') + ':00';
    const fila = porHora.get(marca);
    horas += '<div class="hora-fila"><div class="hora-marca">' + marca + '</div><div class="hora-opciones">';
    if (!fila) {
      horas +=
        '<label class="hora-libre">' +
        '<input type="checkbox" name="hora" value="' + marca + '">' +
        '<span>Sin turno</span></label>';
    } else {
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

  return diasHtml +
    '<form method="post" action="/entrenador/agenda">' +
    '<input type="hidden" name="dia" value="' + diaElegido + '">' +
    '<div class="agenda-campos">' +
    '<p><label for="cupo">Cupo</label>' +
    '<input id="cupo" name="cupo" type="number" min="1" value="1" required></p>' +
    '<p><label for="tipo">Tipo</label>' +
    '<select id="tipo" name="tipo" required>' +
    '<option value="libre">libre</option>' +
    '<option value="con entrenador">con entrenador</option>' +
    '</select></p></div>' +
    horas +
    '<div class="agenda-acciones">' +
    '<button type="submit">Guardar</button>' +
    '<button type="submit" formaction="/entrenador/agenda.html" formmethod="get" name="sacar" value="1">Quitar</button>' +
    '</div></form>';
}

// Arma la agenda del día elegido. Se marcan horas para guardar o sacar.
async function paginaAgenda(req, res, aviso) {
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  const diaElegido = diaPedido(req.query.dia);
  const [turnos] = await base.query(
    'SELECT t.dia, TIME_FORMAT(t.hora, \'%H:%i\') AS hora, t.cupo, t.tipo, ' +
    '(SELECT COUNT(*) FROM SOLICITUD s WHERE s.id_turno = t.id_turno AND s.estado IN (\'aceptada\', \'baja_pedida\')) AS aceptadas ' +
    'FROM TURNO t WHERE t.id_entrenador = ? ' +
    'ORDER BY FIELD(t.dia, \'lunes\', \'martes\', \'miercoles\', \'jueves\', \'viernes\', \'sabado\', \'domingo\'), t.hora',
    [idEntrenador]
  );
  let confirmar = '';
  if (req.query.sacar === '1') {
    const horas = horasPedidas(req.query.sacar_hora);
    if (!horas || horas.length === 0) {
      aviso = aviso || 'Elegí al menos una hora.';
    } else {
      let ocultos = '<input type="hidden" name="confirmar" value="si">' +
        '<input type="hidden" name="dia" value="' + texto(diaElegido) + '">';
      for (const hora of horas) {
        ocultos += '<input type="hidden" name="sacar_hora" value="' + texto(hora) + '">';
      }
      confirmar =
        '<div class="confirmar-accion">' +
        '<p>¿Quitás ' + texto(fraseHoras(diaElegido, horas)) + '?</p>' +
        '<div class="agenda-acciones">' +
        '<form method="post" action="/entrenador/agenda/sacar">' + ocultos +
        '<button type="submit">Confirmar</button></form>' +
        '<form method="get" action="/entrenador/agenda.html">' +
        '<input type="hidden" name="dia" value="' + texto(diaElegido) + '">' +
        '<button type="submit">Volver</button></form>' +
        '</div></div>';
    }
  }
  let pagina = fs.readFileSync(path.join(paginas, 'entrenador', 'agenda.html'), 'utf8');
  pagina = pagina.replace(
    '<div id="semana"></div>',
    () => '<div id="semana">' + calendarioDeAgenda(turnos, diaElegido) + '</div>'
  );
  pagina = pagina.replace('<div id="confirmar-sacar"></div>', '<div id="confirmar-sacar">' + confirmar + '</div>');
  res.send(pagina.replace('<p id="aviso"></p>', '<p id="aviso">' + texto(aviso) + '</p>'));
}

module.exports = { paginaAgenda };
