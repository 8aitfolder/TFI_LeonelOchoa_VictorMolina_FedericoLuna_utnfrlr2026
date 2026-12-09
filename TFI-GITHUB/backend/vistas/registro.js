// Lo anotado en REGISTRO esta semana (inicio y rutina del practicante).
const base = require('../config/base');
const { lunesDeEstaSemana } = require('../comun/fechas');
const { texto } = require('../comun/html');
const { iconoEjercicio } = require('../comun/iconos');

// Arma lo entrenado en esta semana, agrupado por día y rutina.
function htmlSemanaEntrenada(filas) {
  if (filas.length === 0) return '<p>Esta semana no hay ejercicios anotados.</p>';
  const nombres = ['', 'domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
  let html = '';
  let clave = '';
  for (const fila of filas) {
    const titulo = nombres[fila.dia_num] + ' ' + fila.fecha + '. ' + fila.rutina;
    if (titulo !== clave) {
      if (clave !== '') html += '</tbody></table>';
      clave = titulo;
      html += '<h3>' + texto(titulo) + '</h3>' +
        '<table><thead><tr><th>Orden</th><th>Ejercicio</th><th>Series</th><th>Repeticiones</th></tr></thead><tbody>';
    }
    html += '<tr><td>' + fila.orden + '</td><td>' + iconoEjercicio(fila.ejercicio) + texto(fila.ejercicio) + '</td>' +
      '<td>' + fila.series + '</td><td>' + fila.repeticiones + '</td></tr>';
  }
  return html + '</tbody></table>';
}

async function semanaEntrenada(idPracticante) {
  const lunes = lunesDeEstaSemana();
  const [filas] = await base.query(
    'SELECT DAYOFWEEK(fecha) AS dia_num, DATE_FORMAT(fecha, \'%e/%c\') AS fecha, rutina, ejercicio, orden, series, repeticiones ' +
    'FROM REGISTRO WHERE id_practicante = ? AND fecha >= ? AND fecha < DATE_ADD(?, INTERVAL 7 DAY) ' +
    'ORDER BY fecha, rutina, orden',
    [idPracticante, lunes, lunes]
  );
  return htmlSemanaEntrenada(filas);
}

module.exports = { semanaEntrenada };
