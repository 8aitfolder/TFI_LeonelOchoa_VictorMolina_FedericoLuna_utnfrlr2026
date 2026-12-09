// Mes, día y lunes como los usa el resto del programa y las consultas.

// Mes de hoy: AAAA-MM, para el filtro de la caja.
function mesDeHoy() {
  const hoy = new Date();
  return hoy.getFullYear() + '-' + String(hoy.getMonth() + 1).padStart(2, '0');
}

// Del AAAA-MM saca el primer día inclusive y el del mes siguiente (tope exclusivo).
function periodoMes(valor) {
  const partes = /^(\d{4})-(\d{2})$/.exec(valor);
  if (!partes) return null;
  const anio = Number(partes[1]);
  const mes = Number(partes[2]);
  if (mes < 1 || mes > 12) return null;
  const siguienteMes = mes === 12 ? 1 : mes + 1;
  const siguienteAnio = mes === 12 ? anio + 1 : anio;
  return {
    valor: valor,
    inicio: valor + '-01',
    fin: String(siguienteAnio) + '-' + String(siguienteMes).padStart(2, '0') + '-01'
  };
}

// HH:MM a minutos desde medianoche. Si viene mal escrita, null.
function minutosHora(hora) {
  const partes = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hora);
  if (!partes) return null;
  return Number(partes[1]) * 60 + Number(partes[2]);
}

// Nombre del día de hoy, igual que en TURNO.dia (lunes, martes, ...).
function diaDeHoy() {
  return ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'][new Date().getDay()];
}

// Fecha de hoy AAAA-MM-DD: marca si las reglas del día ya corrieron.
function diaCalendarioHoy() {
  const hoy = new Date();
  const mes = String(hoy.getMonth() + 1).padStart(2, '0');
  const dia = String(hoy.getDate()).padStart(2, '0');
  return hoy.getFullYear() + '-' + mes + '-' + dia;
}

// Lunes de esta semana en AAAA-MM-DD, para el registro semanal.
function lunesDeEstaSemana() {
  const hoy = new Date();
  const resta = hoy.getDay() === 0 ? 6 : hoy.getDay() - 1;
  const lunes = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - resta);
  const mes = String(lunes.getMonth() + 1).padStart(2, '0');
  const dia = String(lunes.getDate()).padStart(2, '0');
  return lunes.getFullYear() + '-' + mes + '-' + dia;
}

module.exports = { diaCalendarioHoy, diaDeHoy, lunesDeEstaSemana, mesDeHoy, minutosHora, periodoMes };
