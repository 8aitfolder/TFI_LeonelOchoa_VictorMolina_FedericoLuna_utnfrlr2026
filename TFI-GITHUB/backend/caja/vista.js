// Arma el HTML de la caja con los datos ya leídos.
const fs = require('fs');
const path = require('path');
const paginas = require('../config/paginas');
const { texto } = require('../comun/html');
const { pesos } = require('./servicio');

// Llena practicantes, mes, totales y aviso. No consulta la base.
function renderizarCaja({ practicantes, periodo, totales, esperado, pendiente, aviso, valorCuota }) {
  let opciones = '';
  for (const fila of practicantes) {
    opciones += '<option value="' + fila.id_practicante + '">' + texto(fila.nombre) + '</option>';
  }
  let pagina = fs.readFileSync(path.join(paginas, 'administrador', 'caja.html'), 'utf8');
  pagina = pagina.replace(
    '<option value="">Elegir practicante</option>',
    '<option value="">Elegir practicante</option>' + opciones
  );

  let textoAviso = aviso || '';
  if (textoAviso === '' && practicantes.length === 0) {
    textoAviso = 'No hay practicantes para elegir.';
  }

  let cobros = '';
  let pagos = '';
  let resultado = '';
  let pendienteTexto = '';
  if (!periodo) {
    textoAviso = textoAviso || 'El mes no es válido.';
  } else {
    cobros = pesos(totales.cobros);
    pagos = pesos(totales.pagos);
    resultado = pesos(totales.cobros - totales.pagos);
    pendienteTexto = pesos(pendiente != null ? pendiente : esperado);
    pagina = pagina.replace(
      '<input id="mes" name="mes" type="month" required>',
      '<input id="mes" name="mes" type="month" value="' + periodo.valor + '" required>'
    );
  }

  const valorTexto = valorCuota == null ? 'Todavía no hay un valor.' : pesos(valorCuota);
  pagina = pagina.replace(
    '<span id="valor-cuota"></span>',
    '<span id="valor-cuota">' + texto(valorTexto) + '</span>'
  );
  if (valorCuota != null) {
    const valorCampo = Number(valorCuota).toFixed(2);
    pagina = pagina.replace(
      '<input id="valor-cuota-campo" name="valor" type="number" min="0.01" max="99999999.99" step="0.01" required>',
      '<input id="valor-cuota-campo" name="valor" type="number" min="0.01" max="99999999.99" step="0.01" value="' + valorCampo + '" required>'
    );
    pagina = pagina.replace(
      '<input id="monto-cobro" name="monto" type="number" min="0.01" max="99999999.99" step="0.01" required>',
      '<input id="monto-cobro" name="monto" type="number" min="0.01" max="99999999.99" step="0.01" value="' + valorCampo + '" required>'
    );
  }
  pagina = pagina.replace(
    '<span id="esperado"></span>',
    '<span id="esperado" class="monto-pendiente">' + texto(pendienteTexto) + '</span>'
  );
  pagina = pagina.replace(
    '<span id="cobros"></span>',
    '<span id="cobros" class="monto-cobro">' + texto(cobros) + '</span>'
  );
  pagina = pagina.replace(
    '<span id="pagos"></span>',
    '<span id="pagos" class="monto-pago">' + texto(pagos) + '</span>'
  );
  pagina = pagina.replace(
    '<span id="resultado"></span>',
    '<span id="resultado">' + texto(resultado) + '</span>'
  );
  return pagina.replace(
    '<p id="aviso"></p>',
    '<p id="aviso">' + texto(textoAviso) + '</p>'
  );
}

module.exports = { renderizarCaja };
