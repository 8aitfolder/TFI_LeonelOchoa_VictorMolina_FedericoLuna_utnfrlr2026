// Copia el título de cada columna a su celda.
// En pantalla chica el título se lee junto al valor.
function etiquetarTablas() {
  const tablas = document.querySelectorAll('table');
  for (const tabla of tablas) {
    const titulos = [];
    const cabezas = tabla.querySelectorAll('thead th');
    for (const cabeza of cabezas) titulos.push(cabeza.textContent.trim());
    if (titulos.length === 0) continue;
    const filas = tabla.querySelectorAll('tbody tr');
    for (const fila of filas) {
      const celdas = fila.querySelectorAll('td');
      if (celdas.length !== titulos.length) continue;
      for (let i = 0; i < celdas.length; i += 1) {
        celdas[i].setAttribute('data-etiqueta', titulos[i]);
      }
    }
  }
}

etiquetarTablas();
