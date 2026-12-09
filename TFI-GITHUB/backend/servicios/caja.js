// Chequeo de monto y fecha, y suma de lo esperado del mes.
const base = require('../config/base');

// Monto válido: número, mayor que 0 y que entre en la columna.
function montoValido(valor) {
  return Number.isFinite(valor) && valor > 0 && valor <= 99999999.99;
}

// Fecha del formulario: tiene que ser un día que exista.
function fechaValida(valor) {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor);
  if (!partes) return false;
  const anio = Number(partes[1]);
  const mes = Number(partes[2]);
  const dia = Number(partes[3]);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  return fecha.getUTCFullYear() === anio && fecha.getUTCMonth() === mes - 1 && fecha.getUTCDate() === dia;
}

// Suma la última cuota cobrada de cada practicante activo: es el monto esperado del mes.
async function montoEsperadoActivos() {
  const [filas] = await base.query(
    'SELECT COALESCE(SUM((' +
    'SELECT m.monto FROM MOVIMIENTO m WHERE m.id_practicante = p.id_practicante ' +
    'AND m.tipo = \'cobro\' AND m.monto > 0 ORDER BY m.fecha DESC, m.id_movimiento DESC LIMIT 1' +
    ')), 0) AS esperado FROM PRACTICANTE p WHERE p.estado = \'activo\''
  );
  return Number(filas[0].esperado);
}

// Muestra el monto con dos decimales.
function pesos(valor) {
  return (Math.round(Number(valor) * 100) / 100).toFixed(2);
}

module.exports = { fechaValida, montoEsperadoActivos, montoValido, pesos };
