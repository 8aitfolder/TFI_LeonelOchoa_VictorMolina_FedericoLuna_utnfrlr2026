// Tablero del administrador: quién debe, caja del mes, clases de hoy y chat.
const base = require('../config/base');
const fs = require('fs');
const paginas = require('../config/paginas');
const path = require('path');
const { diaDeHoy } = require('../comun/fechas');
const { tipoDeTurno } = require('../comun/horarios');
const { texto } = require('../comun/html');
const { montoPendienteCuota, pesos } = require('../servicios/caja');
const { bloqueConversacion } = require('../chat/vista');
const { presentesHoy, tablaRecuperaciones } = require('../vistas/clases');

// Arma el inicio del administrador. La cuota sale de un cobro mayor que 0 en el mes, igual que la ficha.
// La conversación es con la persona elegida.
async function paginaMenuAdministrador(req, res, aviso, chat) {
  const dia = diaDeHoy();
  const corte = "m.fecha >= DATE_FORMAT(CURDATE(), '%Y-%m-01') AND m.fecha < DATE_ADD(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 1 MONTH)";
  const [deben] = await base.query(
    'SELECT u.nombre, p.estado FROM PRACTICANTE p JOIN USUARIO u ON u.id_usuario = p.id_usuario ' +
    'WHERE NOT EXISTS (SELECT 1 FROM MOVIMIENTO m WHERE m.id_practicante = p.id_practicante AND m.tipo = \'cobro\' AND m.monto > 0 AND ' + corte + ') ' +
    'ORDER BY u.nombre'
  );
  const [inscriptos] = await base.query('SELECT COUNT(*) AS n FROM PRACTICANTE');
  const [mes] = await base.query(
    'SELECT ' +
    'COALESCE(SUM(CASE WHEN tipo = \'cobro\' THEN monto ELSE 0 END), 0) AS cobros, ' +
    'COALESCE(SUM(CASE WHEN tipo = \'pago\' THEN monto ELSE 0 END), 0) AS pagos ' +
    'FROM MOVIMIENTO ' +
    "WHERE fecha >= DATE_FORMAT(CURDATE(), '%Y-%m-01') " +
    "AND fecha < DATE_ADD(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 1 MONTH)"
  );
  const [limitesMes] = await base.query(
    "SELECT DATE_FORMAT(CURDATE(), '%Y-%m-01') AS inicio, " +
    "DATE_ADD(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 1 MONTH) AS fin"
  );
  const pendiente = await montoPendienteCuota(limitesMes[0].inicio, limitesMes[0].fin);
  const [turnos] = await base.query(
    'SELECT t.id_turno, u.nombre AS entrenador, TIME_FORMAT(t.hora, \'%H:%i\') AS hora, t.tipo, t.cupo, ' +
    '(SELECT COUNT(*) FROM SOLICITUD s WHERE s.id_turno = t.id_turno AND s.estado IN (\'aceptada\', \'baja_pedida\')) AS aceptadas ' +
    'FROM TURNO t JOIN ENTRENADOR e ON e.id_entrenador = t.id_entrenador JOIN USUARIO u ON u.id_usuario = e.id_usuario ' +
    'WHERE t.dia = ? ORDER BY t.hora, u.nombre',
    [dia]
  );
  const [aceptados] = await base.query(
    'SELECT s.id_turno, s.id_practicante, u.nombre FROM SOLICITUD s JOIN TURNO t ON t.id_turno = s.id_turno ' +
    'JOIN PRACTICANTE p ON p.id_practicante = s.id_practicante JOIN USUARIO u ON u.id_usuario = p.id_usuario ' +
    'WHERE t.dia = ? AND s.estado IN (\'aceptada\', \'baja_pedida\') ORDER BY u.nombre',
    [dia]
  );
  const [recuperaciones] = await base.query(
    'SELECT r.id_practicante, r.id_turno, r.id_turno_recuperacion, u.nombre, ' +
    'TIME_FORMAT(tf.hora, \'%H:%i\') AS desde, TIME_FORMAT(tr.hora, \'%H:%i\') AS hasta, r.motivo ' +
    'FROM RECUPERACION r JOIN PRACTICANTE p ON p.id_practicante = r.id_practicante ' +
    'JOIN USUARIO u ON u.id_usuario = p.id_usuario JOIN TURNO tf ON tf.id_turno = r.id_turno ' +
    'JOIN TURNO tr ON tr.id_turno = r.id_turno_recuperacion WHERE r.fecha = CURDATE() ORDER BY tr.hora, u.nombre'
  );
  const [pendientes] = await base.query('SELECT COUNT(*) AS n FROM SOLICITUD WHERE estado = \'pendiente\'');
  const cobros = Number(mes[0].cobros);
  const pagos = Number(mes[0].pagos);
  const resultado = cobros - pagos;
  let filasDeben = '';
  for (const fila of deben) {
    filasDeben += '<tr><td>' + texto(fila.nombre) + '</td><td>' + texto(fila.estado) + '</td></tr>';
  }
  if (deben.length === 0) filasDeben = '<tr><td colspan="2">Nadie debe la cuota de este mes.</td></tr>';
  let filasHoy = '';
  for (const fila of turnos) {
    const nombres = presentesHoy(aceptados, recuperaciones, fila.id_turno).map((nombre) => texto(nombre)).join(', ');
    const lugares = fila.cupo - presentesHoy(aceptados, recuperaciones, fila.id_turno).length;
    filasHoy +=
      '<tr><td>' + texto(fila.hora) + '</td><td>' + texto(fila.entrenador) + '</td><td>' + tipoDeTurno(fila.tipo) + '</td>' +
      '<td>' + (nombres || 'Nadie') + '</td><td>' + (lugares < 0 ? 0 : lugares) + '</td></tr>';
  }
  if (turnos.length === 0) filasHoy = '<tr><td colspan="5">Hoy no hay turnos.</td></tr>';
  const buscar = String(req.query.buscar || '').trim();
  const [existeChat] = chat > 0
    ? await base.query('SELECT id_usuario FROM USUARIO WHERE id_usuario = ? AND id_usuario <> ?', [chat, req.session.id_usuario])
    : [[]];
  const abierto = existeChat.length > 0 ? chat : 0;
  const conversacion = await bloqueConversacion(
    req.session.id_usuario,
    abierto,
    buscar,
    '/administrador/menu.html',
    '/administrador/mensaje',
    '/administrador/mensaje/borrar',
    { sesion: req.session }
  );
  const contenido =
    '<h1>Inicio</h1>' +
    '<div class="cifras">' +
    '<div class="cifra cifra-pendiente"><strong>' + pesos(pendiente) + '</strong><span>falta recaudar</span></div>' +
    '<div class="cifra cifra-cobro"><strong>' + pesos(cobros) + '</strong><span>cobros</span></div>' +
    '<div class="cifra cifra-pago"><strong>' + pesos(pagos) + '</strong><span>pagos</span></div>' +
    '<div class="cifra"><strong>' + pesos(resultado) + '</strong><span>resultado</span></div>' +
    '<div class="cifra"><strong>' + deben.length + ' / ' + inscriptos[0].n + '</strong><span>deben la cuota</span></div>' +
    '<div class="cifra"><strong>' + pendientes[0].n + '</strong><span>pedidos pendientes</span></div>' +
    '</div>' +
    '<p id="aviso">' + texto(aviso) + '</p>' +
    '<h2>Deben la cuota</h2>' +
    '<table><thead><tr><th>Nombre</th><th>Estado</th></tr></thead><tbody id="lista-deben">' + filasDeben + '</tbody></table>' +
    '<h2>Clases de hoy</h2>' +
    '<p>Día: ' + texto(dia) + '.</p>' +
    '<table><thead><tr><th>Hora</th><th>Entrenador</th><th>Tipo</th><th>Aceptados</th><th>Lugares</th></tr></thead><tbody id="lista-clases-hoy">' + filasHoy + '</tbody></table>' +
    tablaRecuperaciones(recuperaciones) +
    conversacion;
  const pagina = fs.readFileSync(path.join(paginas, 'administrador', 'menu.html'), 'utf8');
  res.send(pagina.replace('<main id="tablero"></main>', '<main id="tablero">' + contenido + '</main>'));
}

module.exports = { paginaMenuAdministrador };
