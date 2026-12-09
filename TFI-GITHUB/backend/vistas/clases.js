// Presentes de hoy y lista de quien recuperó hora.
const { texto } = require('../comun/html');

// Quién está en esa hora hoy: el horario fijo, menos quien lo cambió, más quien lo recupera.
function presentesHoy(aceptados, recuperaciones, idTurno) {
  const seVan = new Set(
    recuperaciones.filter((fila) => fila.id_turno === idTurno).map((fila) => fila.id_practicante)
  );
  const quedan = aceptados.filter((fila) => fila.id_turno === idTurno && !seVan.has(fila.id_practicante));
  const llegan = recuperaciones.filter((fila) => fila.id_turno_recuperacion === idTurno);
  return quedan.map((fila) => fila.nombre).concat(llegan.map((fila) => fila.nombre));
}

// Arma la lista del día en que alguien cambió la hora. El horario fijo no se lista acá.
function tablaRecuperaciones(filas) {
  if (filas.length === 0) return '';
  let cuerpo = '';
  for (const fila of filas) {
    cuerpo +=
      '<tr><td>' + texto(fila.nombre) + '</td><td>' + texto(fila.desde) + '</td><td>' + texto(fila.hasta) + '</td>' +
      '<td>' + texto(fila.motivo) + '</td></tr>';
  }
  return '<h2>Recuperaciones de hoy</h2>' +
    '<table><thead><tr><th>Practicante</th><th>De</th><th>A</th><th>Motivo</th></tr></thead><tbody>' +
    cuerpo + '</tbody></table>';
}

module.exports = { presentesHoy, tablaRecuperaciones };
