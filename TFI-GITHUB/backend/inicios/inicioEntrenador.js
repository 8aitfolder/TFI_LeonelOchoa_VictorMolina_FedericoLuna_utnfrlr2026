// Tablero del entrenador: clases de hoy, pedidos pendientes y chat.
const base = require('../config/base');
const fs = require('fs');
const paginas = require('../config/paginas');
const path = require('path');
const { entrenadorDeSesion } = require('../comun/entrenador');
const { diaDeHoy } = require('../comun/fechas');
const { tipoDeTurno } = require('../comun/horarios');
const { texto } = require('../comun/html');
const { bloqueConversacion } = require('../chat/vista');
const { presentesHoy, tablaRecuperaciones } = require('../vistas/clases');

// Arma el inicio del entrenador de la sesión. La conversación es el único canal de mensajes.
async function paginaMenuEntrenador(req, res, aviso, chat) {
  const dia = diaDeHoy();
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  let contenido = '<h1>Inicio</h1><p>Esta sesión no tiene entrenador.</p>';
  if (idEntrenador !== null) {
    const [turnos] = await base.query(
      'SELECT t.id_turno, TIME_FORMAT(t.hora, \'%H:%i\') AS hora, t.tipo, t.cupo, ' +
      '(SELECT COUNT(*) FROM SOLICITUD s WHERE s.id_turno = t.id_turno AND s.estado IN (\'aceptada\', \'baja_pedida\')) AS aceptadas ' +
      'FROM TURNO t WHERE t.id_entrenador = ? AND t.dia = ? ORDER BY t.hora',
      [idEntrenador, dia]
    );
    const [aceptados] = await base.query(
      'SELECT s.id_turno, s.id_practicante, u.nombre FROM SOLICITUD s JOIN TURNO t ON t.id_turno = s.id_turno ' +
      'JOIN PRACTICANTE p ON p.id_practicante = s.id_practicante JOIN USUARIO u ON u.id_usuario = p.id_usuario ' +
      'WHERE t.id_entrenador = ? AND t.dia = ? AND s.estado IN (\'aceptada\', \'baja_pedida\') ORDER BY t.hora, u.nombre',
      [idEntrenador, dia]
    );
    const [recuperaciones] = await base.query(
      'SELECT r.id_practicante, r.id_turno, r.id_turno_recuperacion, u.nombre, ' +
      'TIME_FORMAT(tf.hora, \'%H:%i\') AS desde, TIME_FORMAT(tr.hora, \'%H:%i\') AS hasta, r.motivo ' +
      'FROM RECUPERACION r JOIN PRACTICANTE p ON p.id_practicante = r.id_practicante ' +
      'JOIN USUARIO u ON u.id_usuario = p.id_usuario JOIN TURNO tf ON tf.id_turno = r.id_turno ' +
      'JOIN TURNO tr ON tr.id_turno = r.id_turno_recuperacion ' +
      'WHERE r.fecha = CURDATE() AND tf.id_entrenador = ? ORDER BY tr.hora, u.nombre',
      [idEntrenador]
    );
    const [pedidos] = await base.query(
      'SELECT u.nombre, t.dia, TIME_FORMAT(t.hora, \'%H:%i\') AS hora FROM SOLICITUD s ' +
      'JOIN TURNO t ON t.id_turno = s.id_turno JOIN PRACTICANTE p ON p.id_practicante = s.id_practicante ' +
      'JOIN USUARIO u ON u.id_usuario = p.id_usuario WHERE t.id_entrenador = ? AND s.estado = \'pendiente\' ' +
      'ORDER BY FIELD(t.dia, \'lunes\', \'martes\', \'miercoles\', \'jueves\', \'viernes\', \'sabado\', \'domingo\'), t.hora, u.nombre',
      [idEntrenador]
    );
    const [aCargo] = await base.query(
      'SELECT COUNT(*) AS n FROM PRACTICANTE WHERE id_entrenador = ?',
      [idEntrenador]
    );
    const [deben] = await base.query(
      'SELECT u.nombre FROM PRACTICANTE p JOIN USUARIO u ON u.id_usuario = p.id_usuario ' +
      'WHERE p.id_entrenador = ? AND NOT EXISTS (SELECT 1 FROM MOVIMIENTO m WHERE m.id_practicante = p.id_practicante ' +
      'AND m.tipo = \'cobro\' AND m.monto > 0 AND m.fecha >= DATE_FORMAT(CURDATE(), \'%Y-%m-01\') ' +
      'AND m.fecha < DATE_ADD(DATE_FORMAT(CURDATE(), \'%Y-%m-01\'), INTERVAL 1 MONTH)) ORDER BY u.nombre',
      [idEntrenador]
    );
    const [aCargoChat] = await base.query(
      'SELECT u.id_usuario, u.nombre FROM PRACTICANTE p JOIN USUARIO u ON u.id_usuario = p.id_usuario ' +
      'WHERE p.id_entrenador = ? ORDER BY u.nombre',
      [idEntrenador]
    );
    let filasHoy = '';
    for (const fila of turnos) {
      const gente = presentesHoy(aceptados, recuperaciones, fila.id_turno);
      const nombres = gente.map((nombre) => texto(nombre)).join(', ');
      const lugares = fila.cupo - gente.length;
      filasHoy +=
        '<tr><td>' + texto(fila.hora) + '</td><td>' + tipoDeTurno(fila.tipo) + '</td>' +
        '<td>' + (nombres || 'Nadie') + '</td><td>' + (lugares < 0 ? 0 : lugares) + '</td></tr>';
    }
    if (turnos.length === 0) filasHoy = '<tr><td colspan="4">Hoy no hay clases.</td></tr>';
    let filasPedidos = '';
    for (const fila of pedidos) {
      filasPedidos += '<tr><td>' + texto(fila.nombre) + '</td><td>' + texto(fila.dia) + ' ' + texto(fila.hora) + '</td></tr>';
    }
    if (pedidos.length === 0) filasPedidos = '<tr><td colspan="2">No hay pedidos pendientes.</td></tr>';
    const buscar = String(req.query.buscar || '').trim();
    const [existeChat] = chat > 0
      ? await base.query('SELECT id_usuario FROM USUARIO WHERE id_usuario = ? AND id_usuario <> ?', [chat, req.session.id_usuario])
      : [[]];
    const abierto = existeChat.length > 0 ? chat : 0;
    const conversacion = await bloqueConversacion(
      req.session.id_usuario,
      abierto,
      buscar,
      '/entrenador/menu.html',
      '/entrenador/mensaje',
      '/entrenador/mensaje/borrar',
      { sugeridos: aCargoChat, sesion: req.session }
    );
    let filasDeben = '';
    for (const fila of deben) filasDeben += '<tr><td>' + texto(fila.nombre) + '</td></tr>';
    if (deben.length === 0) filasDeben = '<tr><td>Nadie de este entrenador debe la cuota de este mes.</td></tr>';
    contenido =
      '<h1>Inicio</h1>' +
      '<div class="cifras">' +
      '<div class="cifra"><strong>' + turnos.length + '</strong><span>clases hoy</span></div>' +
      '<div class="cifra"><strong>' + aceptados.length + '</strong><span>practicantes hoy</span></div>' +
      '<div class="cifra"><strong>' + pedidos.length + '</strong><span>pedidos pendientes</span></div>' +
      '<div class="cifra"><strong>' + aCargo[0].n + '</strong><span>a cargo</span></div>' +
      '</div>' +
      '<p id="aviso">' + texto(aviso) + '</p>' +
      '<h2>Clases de hoy</h2>' +
      '<p>Día: ' + texto(dia) + '.</p>' +
      '<table><thead><tr><th>Hora</th><th>Tipo</th><th>Aceptados</th><th>Lugares</th></tr></thead><tbody id="lista-clases-hoy">' + filasHoy + '</tbody></table>' +
      tablaRecuperaciones(recuperaciones) +
      '<h2>Pedidos pendientes</h2>' +
      '<table><thead><tr><th>Practicante</th><th>Turno</th></tr></thead><tbody>' + filasPedidos + '</tbody></table>' +
      '<h2>Deben la cuota</h2>' +
      '<table><thead><tr><th>Nombre</th></tr></thead><tbody id="lista-deben-entrenador">' + filasDeben + '</tbody></table>' +
      conversacion;
  }
  const pagina = fs.readFileSync(path.join(paginas, 'entrenador', 'menu.html'), 'utf8');
  res.send(pagina.replace('<main id="tablero"></main>', '<main id="tablero">' + contenido + '</main>'));
}

module.exports = { paginaMenuEntrenador };
