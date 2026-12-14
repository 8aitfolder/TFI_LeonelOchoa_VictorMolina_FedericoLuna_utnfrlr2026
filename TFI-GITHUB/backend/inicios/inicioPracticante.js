// Tablero del practicante: cuota, horas, rutina, semana anotada y chat.
const base = require('../config/base');
const fs = require('fs');
const paginas = require('../config/paginas');
const path = require('path');
const { diaDeHoy } = require('../comun/fechas');
const { texto } = require('../comun/html');
const { pesos, leerValorCuota } = require('../servicios/caja');
const { bloqueConversacion } = require('../chat/vista');
const { semanaEntrenada } = require('../vistas/registro');
const { consejosRutina, datoRutina } = require('../rutinas/vista');
const { iconoEjercicio } = require('../comun/iconos');

// Si debe el mes y hay un valor de cuota, ese es el monto. Si no, queda el último cobro.
async function montoDebe(persona) {
  if (persona.cuota_al_dia) return 0;
  const valor = await leerValorCuota();
  if (valor != null) return valor;
  return persona.adeudado;
}

// Arma el inicio del practicante de la sesión.
// No calcula calorías: la base no guarda el ejercicio hecho ni el gasto.
// La conversación es el único canal de mensajes con el entrenador y el resto.
async function paginaMenuPracticante(req, res, aviso, chat) {
  const dia = diaDeHoy();
  const [persona] = await base.query(
    'SELECT p.id_practicante, up.nombre AS practicante, ue.id_usuario AS id_entrenador_usuario, ue.nombre AS entrenador, EXISTS (SELECT 1 FROM MOVIMIENTO m WHERE m.id_practicante = p.id_practicante ' +
    'AND m.tipo = \'cobro\' AND m.monto > 0 AND m.fecha >= DATE_FORMAT(CURDATE(), \'%Y-%m-01\') ' +
    'AND m.fecha < DATE_ADD(DATE_FORMAT(CURDATE(), \'%Y-%m-01\'), INTERVAL 1 MONTH)) AS cuota_al_dia, ' +
    'COALESCE((SELECT m.monto FROM MOVIMIENTO m WHERE m.id_practicante = p.id_practicante AND m.tipo = \'cobro\' ' +
    'ORDER BY m.fecha DESC, m.id_movimiento DESC LIMIT 1), 0) AS adeudado ' +
    'FROM PRACTICANTE p JOIN USUARIO up ON up.id_usuario = p.id_usuario ' +
    'LEFT JOIN ENTRENADOR e ON e.id_entrenador = p.id_entrenador ' +
    'LEFT JOIN USUARIO ue ON ue.id_usuario = e.id_usuario WHERE p.id_usuario = ?',
    [req.session.id_usuario]
  );
  let contenido = '<h1>Inicio</h1><p>Esta sesión no tiene practicante.</p>';
  if (persona.length > 0) {
    const [turnos] = await base.query(
      'SELECT t.id_turno, t.dia, TIME_FORMAT(t.hora, \'%H:%i\') AS hora, t.tipo, u.nombre AS entrenador FROM SOLICITUD s ' +
      'JOIN TURNO t ON t.id_turno = s.id_turno JOIN ENTRENADOR e ON e.id_entrenador = t.id_entrenador ' +
      'JOIN USUARIO u ON u.id_usuario = e.id_usuario JOIN PRACTICANTE p ON p.id_practicante = s.id_practicante ' +
      'WHERE p.id_usuario = ? AND s.estado IN (\'aceptada\', \'baja_pedida\') ' +
      'ORDER BY FIELD(t.dia, \'lunes\', \'martes\', \'miercoles\', \'jueves\', \'viernes\', \'sabado\', \'domingo\'), t.hora',
      [req.session.id_usuario]
    );
    const [cambios] = await base.query(
      'SELECT r.id_turno, TIME_FORMAT(tr.hora, \'%H:%i\') AS hora, tr.tipo, u.nombre AS entrenador FROM RECUPERACION r ' +
      'JOIN TURNO tr ON tr.id_turno = r.id_turno_recuperacion ' +
      'JOIN ENTRENADOR e ON e.id_entrenador = tr.id_entrenador JOIN USUARIO u ON u.id_usuario = e.id_usuario ' +
      'JOIN PRACTICANTE p ON p.id_practicante = r.id_practicante ' +
      'WHERE p.id_usuario = ? AND r.fecha = CURDATE()',
      [req.session.id_usuario]
    );
    const [rutinas] = await base.query(
      'SELECT r.id_rutina, r.nombre, r.alimentacion, r.descanso_cuidado FROM ASIGNACION a ' +
      'JOIN RUTINA r ON r.id_rutina = a.id_rutina JOIN PRACTICANTE p ON p.id_practicante = a.id_practicante ' +
      'WHERE p.id_usuario = ? ORDER BY r.nombre, r.id_rutina',
      [req.session.id_usuario]
    );
    const [ejercicios] = await base.query(
      'SELECT re.id_rutina, re.orden, e.nombre AS ejercicio, re.series, re.repeticiones FROM ASIGNACION a ' +
      'JOIN PRACTICANTE p ON p.id_practicante = a.id_practicante JOIN RUTINA_EJERCICIO re ON re.id_rutina = a.id_rutina ' +
      'JOIN EJERCICIO e ON e.id_ejercicio = re.id_ejercicio WHERE p.id_usuario = ? ' +
      'ORDER BY re.id_rutina, re.orden, re.id_ejercicio',
      [req.session.id_usuario]
    );
    const hoy = turnos.filter((fila) => fila.dia === dia).map((fila) => {
      const cambio = cambios.find((item) => item.id_turno === fila.id_turno);
      return cambio ? { hora: cambio.hora, tipo: cambio.tipo, entrenador: cambio.entrenador } : fila;
    });
    let filasHoy = '';
    for (const fila of hoy) {
      filasHoy += '<tr><td>' + texto(fila.hora) + '</td><td>' + texto(fila.tipo) + '</td><td>' + texto(fila.entrenador) + '</td></tr>';
    }
    if (hoy.length === 0) filasHoy = '<tr><td colspan="3">Hoy no tenés un turno aceptado.</td></tr>';
    let filasSemana = '';
    for (const fila of turnos) {
      filasSemana +=
        '<tr><td>' + texto(fila.dia) + '</td><td>' + texto(fila.hora) + '</td><td>' + texto(fila.tipo) + '</td>' +
        '<td>' + texto(fila.entrenador) + '</td><td>' + (fila.dia === dia ? 'Hoy' : '') + '</td></tr>';
    }
    if (turnos.length === 0) filasSemana = '<tr><td colspan="5">No hay turnos aceptados.</td></tr>';
    let rutinaHtml = '';
    if (rutinas.length === 0) {
      rutinaHtml = '<p>No hay una rutina asignada.</p>';
    }
    for (const rutina of rutinas) {
      const lista = ejercicios.filter((fila) => fila.id_rutina === rutina.id_rutina);
      let filas = '';
      for (const ejercicio of lista) {
        filas += '<tr>' + datoRutina('Orden', String(ejercicio.orden)) + datoRutina('Ejercicio', iconoEjercicio(ejercicio.ejercicio) + texto(ejercicio.ejercicio)) + datoRutina('Series', String(ejercicio.series)) + datoRutina('Repeticiones', String(ejercicio.repeticiones)) + '</tr>';
      }
      if (lista.length === 0) filas = '<tr><td colspan="4">No hay ejercicios en esta rutina.</td></tr>';
      rutinaHtml +=
        '<h2>' + texto(rutina.nombre) + '</h2>' +
        '<table class="rutina-practica"><thead><tr><th>Orden</th><th>Ejercicio</th><th>Series</th><th>Repeticiones</th></tr></thead><tbody>' + filas + '</tbody></table>' +
        consejosRutina(rutina.alimentacion, rutina.descanso_cuidado);
    }
    const buscar = String(req.query.buscar || '').trim();
    const [existeChat] = chat > 0
      ? await base.query('SELECT id_usuario FROM USUARIO WHERE id_usuario = ? AND id_usuario <> ?', [chat, req.session.id_usuario])
      : [[]];
    const abierto = existeChat.length > 0 ? chat : 0;
    const conversacion = await bloqueConversacion(
      req.session.id_usuario,
      abierto,
      buscar,
      '/practicante/menu.html',
      '/practicante/mensaje',
      '/practicante/mensaje/borrar',
      {
        sugeridos: persona[0].id_entrenador_usuario ? [{
          id_usuario: persona[0].id_entrenador_usuario,
          nombre: persona[0].entrenador
        }] : [],
        sesion: req.session
      }
    );
    contenido =
      '<h1>Inicio</h1>' +
      '<div class="cifras">' +
      '<div class="cifra"><strong>' + pesos(await montoDebe(persona[0])) + '</strong><span>Debe</span></div>' +
      '<div class="cifra"><strong>' + hoy.length + '</strong><span>clases hoy</span></div>' +
      '<div class="cifra"><strong>' + turnos.length + '</strong><span>turnos aceptados</span></div>' +
      '<div class="cifra"><strong>' + ejercicios.length + '</strong><span>ejercicios de la rutina</span></div>' +
      '</div>' +
      '<p>Entrenador: ' + texto(persona[0].entrenador || 'Sin asignar') + '.</p>' +
      '<p id="aviso">' + texto(aviso) + '</p>' +
      '<h2>Hoy</h2>' +
      '<table><thead><tr><th>Hora</th><th>Tipo</th><th>Entrenador</th></tr></thead><tbody id="lista-horarios-hoy">' + filasHoy + '</tbody></table>' +
      '<h2>Semana</h2>' +
      '<table><thead><tr><th>Día</th><th>Hora</th><th>Tipo</th><th>Entrenador</th><th>Hoy</th></tr></thead><tbody id="lista-horarios-semana">' + filasSemana + '</tbody></table>' +
      '<h2>Rutina asignada</h2>' +
      rutinaHtml +
      '<h2>Esta semana</h2>' +
      await semanaEntrenada(persona[0].id_practicante) +
      conversacion;
  }
  let pagina = fs.readFileSync(path.join(paginas, 'practicante', 'menu.html'), 'utf8');
  pagina = pagina.replace('<main id="tablero"></main>', '<main id="tablero">' + contenido + '</main>');
  // Si falta la cuota del mes, el inicio avisa que hay que pagarla para pedir prácticas.
  if (persona.length > 0 && !Number(persona[0].cuota_al_dia)) {
    pagina = pagina.replace(
      '</body>',
      '<div id="aviso-cuota" class="aviso-cuota" role="dialog" aria-modal="true" aria-labelledby="aviso-cuota-texto">' +
        '<div class="aviso-cuota-caja">' +
          '<p id="aviso-cuota-texto">Debe pagar la cuota adeudada para poder solicitar prácticas.</p>' +
          '<button type="button" class="aviso-cuota-cerrar">Cerrar</button>' +
        '</div>' +
      '</div>' +
      '<script src="/js/practicante/cuota.js?v=cuota"></script>' +
      '</body>'
    );
  }
  res.send(pagina);
}

module.exports = { paginaMenuPracticante };
