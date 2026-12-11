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
  // El valor de la cuota lo carga el administrador en la caja.
  await base.query(
    'CREATE TABLE IF NOT EXISTS CUOTA (' +
    'id_cuota INT NOT NULL, ' +
    'valor DECIMAL(10, 2) NOT NULL, ' +
    'PRIMARY KEY (id_cuota)' +
    ')'
  );
  // El practicante puede quedar sin entrenador al inscribirse.
  const [entrenadorPracticante] = await base.query("SHOW COLUMNS FROM PRACTICANTE LIKE 'id_entrenador'");
  if (entrenadorPracticante.length > 0 && entrenadorPracticante[0].Null === 'NO') {
    await base.query('ALTER TABLE PRACTICANTE MODIFY id_entrenador INT NULL');
  }
  listo = true;
}

module.exports = { asegurarEsquema };
