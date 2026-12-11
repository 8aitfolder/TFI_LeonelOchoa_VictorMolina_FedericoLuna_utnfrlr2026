// Reglas de la caja: validación de monto y fecha, y armado del alta de cobro o pago.
const {
  existePracticante,
  guardarValorCuota,
  insertarCobro,
  insertarPago,
  leerValorCuota,
  listarPracticantes,
  montoEsperadoActivos,
  montoPendienteCuota,
  totalesDelPeriodo
} = require('./consultas');

const METODOS = ['efectivo', 'debito', 'credito', 'billetera virtual'];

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

// Muestra el monto con signo pesos, puntos de mil y coma decimal (sin cortar el $).
function pesos(valor) {
  const n = Math.round(Number(valor) * 100) / 100;
  const negativo = n < 0;
  const fijo = Math.abs(n).toFixed(2);
  const partes = fijo.split('.');
  const entero = partes[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (negativo ? '-$\u00a0' : '$\u00a0') + entero + ',' + partes[1];
}

function metodosDePago() {
  return METODOS.slice();
}

// Datos de la pantalla: practicantes, totales del mes y lo que falta recaudar.
async function datosDeCaja(mesPedido, mesDeHoy, periodoMes) {
  const practicantes = await listarPracticantes();
  const pedido = mesPedido || mesDeHoy();
  const periodo = periodoMes(pedido);
  const valorCuota = await leerValorCuota();
  if (!periodo) {
    return { practicantes, periodo: null, totales: null, esperado: null, pendiente: null, valorCuota };
  }
  const totales = await totalesDelPeriodo(periodo.inicio, periodo.fin);
  const esperado = await montoEsperadoActivos();
  const pendiente = await montoPendienteCuota(periodo.inicio, periodo.fin);
  return { practicantes, periodo, totales, esperado, pendiente, valorCuota };
}

// Valida el valor de la cuota y lo guarda.
async function guardarCuota(cuerpo) {
  const valor = Number(cuerpo.valor);
  if (!montoValido(valor)) return 'monto';
  await guardarValorCuota(Math.round(valor * 100) / 100);
  return 'cuota';
}

// Valida el cuerpo y deja listo el alta. Sin tocar la base todavía.
function prepararMovimiento(idUsuario, cuerpo) {
  const tipo = String(cuerpo.tipo || '') === 'pago' ? 'pago' : 'cobro';
  const fecha = String(cuerpo.fecha || '');
  const concepto = String(cuerpo.concepto || '').trim();
  const monto = Number(cuerpo.monto);
  if (!fechaValida(fecha)) return { aviso: 'fecha', tipo };
  if (concepto === '' || concepto.length > 160) return { aviso: 'concepto', tipo };
  if (!montoValido(monto)) return { aviso: 'monto', tipo };

  const metodo = String(cuerpo.metodo_pago || '');
  if (!METODOS.includes(metodo)) return { aviso: 'metodo', tipo };

  if (tipo === 'pago') {
    return {
      tipo,
      movimiento: { idUsuario, fecha, concepto, monto, metodo }
    };
  }

  const idPracticante = Number(cuerpo.id_practicante);
  if (!Number.isInteger(idPracticante) || idPracticante <= 0) return { aviso: 'practicante', tipo };
  return {
    tipo,
    movimiento: { idUsuario, idPracticante, fecha, concepto, monto, metodo }
  };
}

// Guarda el cobro o el pago. Devuelve el aviso de resultado.
async function guardarMovimiento(preparado) {
  if (preparado.tipo === 'pago') {
    await insertarPago(preparado.movimiento);
    return 'guardado';
  }
  if (!(await existePracticante(preparado.movimiento.idPracticante))) return 'falta';
  await insertarCobro(preparado.movimiento);
  return 'guardado';
}

module.exports = {
  datosDeCaja,
  fechaValida,
  guardarCuota,
  guardarMovimiento,
  leerValorCuota,
  metodosDePago,
  montoEsperadoActivos,
  montoPendienteCuota,
  montoValido,
  pesos,
  prepararMovimiento
};
