// Compatibilidad: la pantalla de caja se arma en caja/vista.js.
const { mesDeHoy, periodoMes } = require('../comun/fechas');
const { datosDeCaja } = require('../caja/servicio');
const { renderizarCaja } = require('../caja/vista');

async function paginaCaja(res, aviso, mesPedido) {
  const datos = await datosDeCaja(mesPedido, mesDeHoy, periodoMes);
  res.send(renderizarCaja({ ...datos, aviso }));
}

module.exports = { paginaCaja };
