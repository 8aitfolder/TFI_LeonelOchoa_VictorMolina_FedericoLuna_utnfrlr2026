// Completa columnas nuevas en una base que ya estaba cargada.
const base = require('../config/base');

let listo = false;

async function asegurarEsquema() {
  if (listo) return;
  const [estado] = await base.query("SHOW COLUMNS FROM USUARIO LIKE 'estado'");
  if (estado.length === 0) {
    await base.query(
      "ALTER TABLE USUARIO ADD COLUMN estado ENUM('activo', 'inactivo') NOT NULL DEFAULT 'activo'"
    );
  }
  await base.query(
    "ALTER TABLE MOVIMIENTO MODIFY COLUMN metodo_pago ENUM(" +
    "'efectivo', 'transferencia', 'debito', 'credito', 'mercado pago', 'billetera virtual'" +
    ") NULL"
  );
  listo = true;
}

module.exports = { asegurarEsquema };
