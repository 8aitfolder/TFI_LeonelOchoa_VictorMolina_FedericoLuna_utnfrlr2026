// Listas y botones de confirmación de pedidos del entrenador.
const base = require('../config/base');
const fs = require('fs');
const paginas = require('../config/paginas');
const path = require('path');
const { entrenadorDeSesion } = require('../comun/entrenador');
const { texto } = require('../comun/html');
const { ACEPTACION_MANUAL } = require('../comun/aceptacion');

// Arma las acciones con confirmación de un pedido de este entrenador.
function accionesSolicitud(fila, confirmar, accion, botones) {
  const oculto = '<input type="hidden" name="id_solicitud" value="' + fila.id_solicitud + '">';
  if (confirmar === fila.id_solicitud && botones.some((b) => b.accion === accion)) {
    const elegido = botones.find((b) => b.accion === accion);
    return '<p>' + elegido.pregunta + '</p>' +
      '<form method="post" action="' + elegido.ruta + '">' + oculto +
      '<input type="hidden" name="confirmar" value="si">' +
      '<button type="submit">Confirmar</button></form>' +
      '<form method="get" action="/entrenador/solicitudes.html"><button type="submit">Volver</button></form>';
  }
  let html = '';
  for (const boton of botones) {
    html +=
      '<form method="get" action="/entrenador/solicitudes.html">' +
      '<input type="hidden" name="confirmar" value="' + fila.id_solicitud + '">' +
      '<input type="hidden" name="accion" value="' + boton.accion + '">' +
      '<button type="submit">' + boton.etiqueta + '</button></form>';
  }
  return html;
}

// Arma pedidos nuevos, pedidos de baja y la clase aceptada. Cada decisión pide confirmación.
async function paginaSolicitudes(req, res, aviso) {
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  const confirmar = Number(req.query.confirmar);
  const accion = String(req.query.accion || 'aceptar');
  const [pedidos] = await base.query(
    'SELECT s.id_solicitud, u.nombre, t.dia, TIME_FORMAT(t.hora, \'%H:%i\') AS hora ' +
    'FROM SOLICITUD s ' +
    'JOIN TURNO t ON t.id_turno = s.id_turno ' +
    'JOIN PRACTICANTE p ON p.id_practicante = s.id_practicante ' +
    'JOIN USUARIO u ON u.id_usuario = p.id_usuario ' +
    'WHERE t.id_entrenador = ? AND s.estado = \'pendiente\' ' +
    'ORDER BY s.id_solicitud DESC',
    [idEntrenador]
  );
  let filas = '';
  for (const fila of pedidos) {
    const acciones = ACEPTACION_MANUAL
      ? accionesSolicitud(fila, confirmar, accion, [
        { accion: 'aceptar', etiqueta: 'Aceptar', pregunta: '¿Aceptás este pedido?', ruta: '/entrenador/solicitudes/aceptar' },
        { accion: 'rechazar', etiqueta: 'Rechazar', pregunta: '¿Rechazás este pedido?', ruta: '/entrenador/solicitudes/rechazar' }
      ])
      : '';
    filas +=
      '<tr>' +
      '<td>' + texto(fila.nombre) + '</td>' +
      '<td>' + texto(fila.dia) + ' ' + texto(fila.hora) + '</td>' +
      '<td>' + acciones + '</td></tr>';
  }
  if (pedidos.length === 0) {
    filas = '<tr><td colspan="3">No hay pedidos.</td></tr>';
  }

  const [bajas] = await base.query(
    'SELECT s.id_solicitud, u.nombre, t.dia, TIME_FORMAT(t.hora, \'%H:%i\') AS hora ' +
    'FROM SOLICITUD s ' +
    'JOIN TURNO t ON t.id_turno = s.id_turno ' +
    'JOIN PRACTICANTE p ON p.id_practicante = s.id_practicante ' +
    'JOIN USUARIO u ON u.id_usuario = p.id_usuario ' +
    'WHERE t.id_entrenador = ? AND s.estado = \'baja_pedida\' ' +
    'ORDER BY s.id_solicitud DESC',
    [idEntrenador]
  );
  let filasBaja = '';
  for (const fila of bajas) {
    const acciones = accionesSolicitud(fila, confirmar, accion, [
      { accion: 'aceptar_baja', etiqueta: 'Aceptar baja', pregunta: '¿Aceptás la baja de este practicante?', ruta: '/entrenador/solicitudes/aceptar-baja' },
      { accion: 'rechazar_baja', etiqueta: 'Rechazar baja', pregunta: '¿Rechazás la baja? Sigue en la clase.', ruta: '/entrenador/solicitudes/rechazar-baja' }
    ]);
    filasBaja +=
      '<tr>' +
      '<td>' + texto(fila.nombre) + '</td>' +
      '<td>' + texto(fila.dia) + ' ' + texto(fila.hora) + '</td>' +
      '<td>' + acciones + '</td></tr>';
  }
  if (bajas.length === 0) {
    filasBaja = '<tr><td colspan="3">No hay pedidos de baja.</td></tr>';
  }

  const [clase] = await base.query(
    'SELECT s.id_solicitud, u.nombre, t.dia, TIME_FORMAT(t.hora, \'%H:%i\') AS hora ' +
    'FROM SOLICITUD s ' +
    'JOIN TURNO t ON t.id_turno = s.id_turno ' +
    'JOIN PRACTICANTE p ON p.id_practicante = s.id_practicante ' +
    'JOIN USUARIO u ON u.id_usuario = p.id_usuario ' +
    'WHERE t.id_entrenador = ? AND s.estado = \'aceptada\' ' +
    'ORDER BY FIELD(t.dia, \'lunes\', \'martes\', \'miercoles\', \'jueves\', \'viernes\', \'sabado\', \'domingo\'), t.hora, u.nombre',
    [idEntrenador]
  );
  let filasClase = '';
  for (const fila of clase) {
    const acciones = accionesSolicitud(fila, confirmar, accion, [
      { accion: 'dar_baja', etiqueta: 'Dar de baja', pregunta: '¿Das de baja a este practicante de la clase?', ruta: '/entrenador/solicitudes/dar-baja' }
    ]);
    filasClase +=
      '<tr>' +
      '<td>' + texto(fila.nombre) + '</td>' +
      '<td>' + texto(fila.dia) + ' ' + texto(fila.hora) + '</td>' +
      '<td>' + acciones + '</td></tr>';
  }
  if (clase.length === 0) {
    filasClase = '<tr><td colspan="3">No hay practicantes en clase.</td></tr>';
  }

  let pagina = fs.readFileSync(path.join(paginas, 'entrenador', 'solicitudes.html'), 'utf8');
  pagina = pagina.replace('<tbody id="lista-solicitudes"></tbody>', '<tbody id="lista-solicitudes">' + filas + '</tbody>');
  pagina = pagina.replace('<tbody id="lista-bajas"></tbody>', '<tbody id="lista-bajas">' + filasBaja + '</tbody>');
  pagina = pagina.replace('<tbody id="lista-clase"></tbody>', '<tbody id="lista-clase">' + filasClase + '</tbody>');
  res.send(pagina.replace('<p id="aviso-cupo"></p>', '<p id="aviso-cupo">' + texto(aviso) + '</p>'));
}

module.exports = { paginaSolicitudes };
