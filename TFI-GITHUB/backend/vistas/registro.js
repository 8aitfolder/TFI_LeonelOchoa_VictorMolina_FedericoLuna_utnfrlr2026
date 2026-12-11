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
        '<table class="rutina-practica"><thead><tr><th>Orden</th><th>Ejercicio</th><th>Series</th><th>Repeticiones</th></tr></thead><tbody>';
    }
    html += '<tr>' +
      '<td class="dato-linea"><span class="dato-nombre">Orden</span> <span class="dato-valor">' + fila.orden + '</span></td>' +
      '<td class="dato-linea"><span class="dato-nombre">Ejercicio</span> <span class="dato-valor">' + iconoEjercicio(fila.ejercicio) + texto(fila.ejercicio) + '</span></td>' +
      '<td class="dato-linea"><span class="dato-nombre">Series</span> <span class="dato-valor">' + fila.series + '</span></td>' +
      '<td class="dato-linea"><span class="dato-nombre">Repeticiones</span> <span class="dato-valor">' + fila.repeticiones + '</span></td>' +
      '</tr>';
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
