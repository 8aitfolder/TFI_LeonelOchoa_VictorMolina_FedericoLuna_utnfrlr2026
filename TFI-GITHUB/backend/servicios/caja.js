// Valida los importes y calcula el valor esperado de las cuotas.
const base = require('../config/base');

// Dice si el monto es un número finito, mayor que 0 y dentro del tope de la columna.
function montoValido(valor) {
  return Number.isFinite(valor) && valor > 0 && valor <= 99999999.99;
}

// Dice si la fecha del formulario es un día real, con año, mes y día.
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

// Deja un monto con dos decimales.
function pesos(valor) {
  return (Math.round(Number(valor) * 100) / 100).toFixed(2);
}

module.exports = { fechaValida, montoEsperadoActivos, montoValido, pesos };
