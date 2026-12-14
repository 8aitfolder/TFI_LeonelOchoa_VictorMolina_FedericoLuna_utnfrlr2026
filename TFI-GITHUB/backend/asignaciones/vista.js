// Pantalla para poner una rutina a uno o más practicantes a cargo.
const base = require('../config/base');
const fs = require('fs');
const paginas = require('../config/paginas');
const path = require('path');
const { entrenadorDeSesion } = require('../comun/entrenador');
const { texto } = require('../comun/html');

// Arma la asignación con los desplegables, la lista y el aviso.
async function paginaAsignacion(req, res, aviso) {
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  const [rutinas] = await base.query(
    'SELECT id_rutina, nombre FROM RUTINA WHERE id_entrenador = ? ORDER BY nombre',
    [idEntrenador]
  );
  const [practicantes] = await base.query(
    'SELECT p.id_practicante, u.nombre FROM PRACTICANTE p ' +
    'JOIN USUARIO u ON u.id_usuario = p.id_usuario ' +
    'WHERE p.id_entrenador = ? ORDER BY u.nombre',
    [idEntrenador]
  );
  const [asignaciones] = await base.query(
    'SELECT a.id_asignacion, u.nombre AS practicante, r.nombre AS rutina FROM ASIGNACION a ' +
    'JOIN RUTINA r ON r.id_rutina = a.id_rutina ' +
    'JOIN PRACTICANTE p ON p.id_practicante = a.id_practicante ' +
    'JOIN USUARIO u ON u.id_usuario = p.id_usuario ' +
    'WHERE r.id_entrenador = ? ORDER BY r.nombre, u.nombre',
    [idEntrenador]
  );
  let opcionesRutina = '';
  for (const fila of rutinas) {
    opcionesRutina += '<option value="' + fila.id_rutina + '">' + texto(fila.nombre) + '</option>';
  }
  let opcionesPracticante = '';
  for (const fila of practicantes) {
    opcionesPracticante += '<option value="' + fila.id_practicante + '">' + texto(fila.nombre) + '</option>';
  }
  let filas = '';
  const confirmar = Number(req.query.sacar);
  for (const fila of asignaciones) {
    let accion = '';
    if (confirmar === fila.id_asignacion) {
      accion =
        '<div class="confirmar-accion" id="confirmar-sacar">' +
        '<form method="post" action="/entrenador/asignacion/sacar">' +
        '<input type="hidden" name="confirmar" value="si">' +
        '<input type="hidden" name="id_asignacion" value="' + fila.id_asignacion + '">' +
        '<p>¿Quitás ' + texto(fila.rutina) + ' de ' + texto(fila.practicante) + '?</p>' +
        '<button type="submit">Confirmar</button></form>' +
        '<form method="get" action="/entrenador/asignacion.html"><button type="submit">Volver</button></form>' +
        '</div>';
    } else {
      accion =
        '<form method="get" action="/entrenador/asignacion.html">' +
        '<input type="hidden" name="sacar" value="' + fila.id_asignacion + '">' +
        '<button type="submit">Quitar</button></form>';
    }
    filas +=
      '<tr><td>' + texto(fila.practicante) + '</td>' +
      '<td>' + texto(fila.rutina) + '</td>' +
      '<td>' + accion + '</td></tr>';
  }
  if (asignaciones.length === 0) {
    filas = '<tr><td colspan="3">No hay practicantes en las rutinas.</td></tr>';
  }
  let pagina = fs.readFileSync(path.join(paginas, 'entrenador', 'asignacion.html'), 'utf8');
  pagina = pagina.replace(
    '<option value="">Elegir rutina</option>',
    '<option value="">Elegir rutina</option>' + opcionesRutina
  );
  pagina = pagina.replace(
    '<option value="">Elegir practicante</option>',
    '<option value="">Elegir practicante</option>' + opcionesPracticante
  );
  pagina = pagina.replace(
    '<tbody id="lista-asignacion"></tbody>',
    '<tbody id="lista-asignacion">' + filas + '</tbody>'
  );
  res.send(pagina.replace('<p id="aviso"></p>', '<p id="aviso">' + texto(aviso) + '</p>'));
}

module.exports = { paginaAsignacion };
