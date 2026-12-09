// Interpreta las horas, días y rangos utilizados en fichas, agenda y pedidos.
const { diaDeHoy, minutosHora } = require('./fechas');
const { texto } = require('./html');

const dias = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'];

// Arma una hora en punto por cada hora del rango. Hasta no se incluye.
function horasDelRango(desde, hasta) {
  const inicio = minutosHora(desde);
  const fin = minutosHora(hasta);
  if (inicio === null || fin === null || fin <= inicio) return [];
  const horas = [];
  for (let minuto = inicio; minuto < fin && horas.length < 18; minuto += 60) {
    const hora = Math.floor(minuto / 60);
    const resto = minuto % 60;
    horas.push(String(hora).padStart(2, '0') + ':' + String(resto).padStart(2, '0'));
  }
  return horas;
}

// Devuelve la hora siguiente, en punto. Si pasa de las 23, devuelve vacío.
function horaSiguiente(hora) {
  const minuto = minutosHora(hora);
  if (minuto === null || minuto + 60 >= 24 * 60) return '';
  const total = minuto + 60;
  return String(Math.floor(total / 60)).padStart(2, '0') + ':' + String(total % 60).padStart(2, '0');
}

// Lee día, desde y hasta. Hasta no entra. Si no sirve, devuelve null.
function rangoPedido(origen) {
  const dia = String(origen.dia || '');
  const desde = String(origen.desde || '');
  const hasta = String(origen.hasta || '');
  const horas = horasDelRango(desde, hasta);
  const inicio = minutosHora(desde);
  const fin = minutosHora(hasta);
  if ((dia !== 'todos' && !dias.includes(dia)) || horas.length === 0 || !desde.endsWith(':00') || !hasta.endsWith(':00')) return null;
  if (fin - inicio > 18 * 60) return null;
  return { dia, desde, hasta, horas };
}

// Arma la frase del rango. Todos los días no nombra un solo día.
function fraseRango(rango) {
  if (rango.dia === 'todos') return 'de ' + rango.desde + ' a ' + rango.hasta + ', todos los días';
  return 'el ' + rango.dia + ' de ' + rango.desde + ' a ' + rango.hasta;
}

// Junta horas en punto marcadas en la agenda. Varias llegan como lista.
function horasPedidas(valor) {
  if (valor === undefined || valor === '') return [];
  const lista = Array.isArray(valor) ? valor : [valor];
  const horas = [];
  for (const item of lista) {
    const hora = String(item || '');
    if (!/^(?:[01]\d|2[0-3]):00$/.test(hora)) return null;
    if (!horas.includes(hora)) horas.push(hora);
  }
  return horas;
}

// Arma la frase de las horas marcadas de un día.
function fraseHoras(dia, horas) {
  return 'el ' + dia + ' a las ' + horas.join(', ');
}

// Junta los turnos marcados. Uno solo llega como texto; varios, como lista.
function idsDePedido(valor) {
  if (valor === undefined || valor === '') return [];
  const lista = Array.isArray(valor) ? valor : [valor];
  const ids = [];
  for (const item of lista) {
    const id = Number(item);
    if (!Number.isInteger(id) || id <= 0) return null;
    if (!ids.includes(id)) ids.push(id);
  }
  return ids;
}

// Escribe el tipo del turno como se lee en el día.
function tipoDeTurno(tipo) {
  if (tipo === 'libre') return 'Libre';
  if (tipo === 'con entrenador') return 'Con entrenador';
  return texto(tipo);
}

// Días de la semana, con el nombre que guarda TURNO.dia.
function diasDeLaSemana() {
  return [
    ['lunes', 'Lunes'],
    ['martes', 'Martes'],
    ['miercoles', 'Miércoles'],
    ['jueves', 'Jueves'],
    ['viernes', 'Viernes'],
    ['sabado', 'Sábado'],
    ['domingo', 'Domingo']
  ];
}

// Deja solo un día de la semana. Si no vale, usa el de hoy.
function diaPedido(valor) {
  const pedido = String(valor || '').trim().toLowerCase();
  for (const dia of diasDeLaSemana()) {
    if (dia[0] === pedido) return pedido;
  }
  return diaDeHoy();
}

module.exports = { diaPedido, diasDeLaSemana, fraseHoras, horasPedidas, idsDePedido, tipoDeTurno };
