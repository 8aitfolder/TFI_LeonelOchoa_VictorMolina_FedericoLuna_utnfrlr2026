// Cobro, pago y totales del mes en la misma pantalla.
const base = require('../config/base');
const fs = require('fs');
const paginas = require('../config/paginas');
const path = require('path');
const { mesDeHoy, periodoMes } = require('../comun/fechas');
const { texto } = require('../comun/html');
const { montoEsperadoActivos, pesos } = require('../servicios/caja');

// Arma la caja con cobro, pago y el mes: esperado, cobros, pagos y resultado.
async function paginaCaja(res, aviso, mesPedido) {
  const [practicantes] = await base.query(
    'SELECT p.id_practicante, u.nombre FROM PRACTICANTE p JOIN USUARIO u ON u.id_usuario = p.id_usuario ORDER BY u.nombre'
  );
  let opciones = '';
  for (const fila of practicantes) {
    opciones += '<option value="' + fila.id_practicante + '">' + texto(fila.nombre) + '</option>';
  }
  let pagina = fs.readFileSync(path.join(paginas, 'administrador', 'caja.html'), 'utf8');
  pagina = pagina.replace(
    '<option value="">Elegir practicante</option>',
    '<option value="">Elegir practicante</option>' + opciones
  );
  if (aviso === '' && practicantes.length === 0) {
    aviso = 'No hay practicantes para elegir.';
  }

  const pedido = mesPedido || mesDeHoy();
  let cobros = '';
  let pagos = '';
  let resultado = '';
  let esperado = '';
  let mesValor = '';
  const periodo = periodoMes(pedido);
  if (!periodo) {
    aviso = aviso || 'El mes no es válido.';
  } else {
    mesValor = periodo.valor;
    const [filas] = await base.query(
      'SELECT ' +
      'COALESCE(SUM(CASE WHEN tipo = \'cobro\' THEN monto ELSE 0 END), 0) AS cobros, ' +
      'COALESCE(SUM(CASE WHEN tipo = \'pago\' THEN monto ELSE 0 END), 0) AS pagos ' +
      'FROM MOVIMIENTO WHERE fecha >= ? AND fecha < ?',
      [periodo.inicio, periodo.fin]
    );
    const totalCobros = Number(filas[0].cobros);
    const totalPagos = Number(filas[0].pagos);
    cobros = pesos(totalCobros);
    pagos = pesos(totalPagos);
    resultado = pesos(totalCobros - totalPagos);
    esperado = pesos(await montoEsperadoActivos());
  }
  if (mesValor) {
    pagina = pagina.replace(
      '<input id="mes" name="mes" type="month" required>',
      '<input id="mes" name="mes" type="month" value="' + mesValor + '" required>'
    );
  }
  pagina = pagina.replace('<span id="esperado"></span>', '<span id="esperado">' + texto(esperado) + '</span>');
  pagina = pagina.replace('<span id="cobros"></span>', '<span id="cobros">' + texto(cobros) + '</span>');
  pagina = pagina.replace('<span id="pagos"></span>', '<span id="pagos">' + texto(pagos) + '</span>');
  pagina = pagina.replace('<span id="resultado"></span>', '<span id="resultado">' + texto(resultado) + '</span>');
  res.send(pagina.replace(
    '<p id="aviso"></p>',
    '<p id="aviso">' + texto(aviso || '') + '</p>'
  ));
}

module.exports = { paginaCaja };
