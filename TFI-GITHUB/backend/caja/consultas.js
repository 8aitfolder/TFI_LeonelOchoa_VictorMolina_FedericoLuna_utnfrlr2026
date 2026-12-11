// Lectura y escritura de MOVIMIENTO y de la cuota al día.
const base = require('../config/base');

// Lista practicantes para el desplegable del cobro.
async function listarPracticantes() {
  const [filas] = await base.query(
    'SELECT p.id_practicante, u.nombre FROM PRACTICANTE p JOIN USUARIO u ON u.id_usuario = p.id_usuario ORDER BY u.nombre'
  );
  return filas;
}

// Suma cobros y pagos del período [inicio, fin).
async function totalesDelPeriodo(inicio, fin) {
  const [filas] = await base.query(
    'SELECT ' +
    'COALESCE(SUM(CASE WHEN tipo = \'cobro\' THEN monto ELSE 0 END), 0) AS cobros, ' +
    'COALESCE(SUM(CASE WHEN tipo = \'pago\' THEN monto ELSE 0 END), 0) AS pagos ' +
    'FROM MOVIMIENTO WHERE fecha >= ? AND fecha < ?',
    [inicio, fin]
  );
  return {
    cobros: Number(filas[0].cobros),
    pagos: Number(filas[0].pagos)
  };
}

// Lee el valor de la cuota. Si todavía no se cargó, devuelve nulo.
async function leerValorCuota() {
  const [filas] = await base.query('SELECT valor FROM CUOTA WHERE id_cuota = 1');
  if (filas.length === 0) return null;
  return Number(filas[0].valor);
}

// Guarda el valor de la cuota del gimnasio.
async function guardarValorCuota(valor) {
  await base.query(
    'INSERT INTO CUOTA (id_cuota, valor) VALUES (1, ?) ON DUPLICATE KEY UPDATE valor = ?',
    [valor, valor]
  );
}

// Suma la última cuota cobrada de cada practicante activo: monto esperado del mes.
// Si hay un valor de cuota cargado, el esperado es ese valor por cada practicante activo.
async function montoEsperadoActivos() {
  const valor = await leerValorCuota();
  if (valor != null) {
    const [filas] = await base.query(
      'SELECT COUNT(*) AS n FROM PRACTICANTE WHERE estado = \'activo\''
    );
    return Number(filas[0].n) * valor;
  }
  const [filas] = await base.query(
    'SELECT COALESCE(SUM((' +
    'SELECT m.monto FROM MOVIMIENTO m WHERE m.id_practicante = p.id_practicante ' +
    'AND m.tipo = \'cobro\' AND m.monto > 0 ORDER BY m.fecha DESC, m.id_movimiento DESC LIMIT 1' +
    ')), 0) AS esperado FROM PRACTICANTE p WHERE p.estado = \'activo\''
  );
  return Number(filas[0].esperado);
}

// Suma lo que falta de quienes aún no tienen cobro en el período [inicio, fin).
// Si hay un valor de cuota cargado, cada deudor suma ese valor.
async function montoPendienteCuota(inicio, fin) {
  const valor = await leerValorCuota();
  if (valor != null) {
    const [filas] = await base.query(
      'SELECT COUNT(*) AS n FROM PRACTICANTE p WHERE p.estado = \'activo\' ' +
      'AND NOT EXISTS (' +
      'SELECT 1 FROM MOVIMIENTO c WHERE c.id_practicante = p.id_practicante ' +
      'AND c.tipo = \'cobro\' AND c.monto > 0 AND c.fecha >= ? AND c.fecha < ?' +
      ')',
      [inicio, fin]
    );
    return Number(filas[0].n) * valor;
  }
  const [filas] = await base.query(
    'SELECT COALESCE(SUM((' +
    'SELECT m.monto FROM MOVIMIENTO m WHERE m.id_practicante = p.id_practicante ' +
    'AND m.tipo = \'cobro\' AND m.monto > 0 ORDER BY m.fecha DESC, m.id_movimiento DESC LIMIT 1' +
    ')), 0) AS pendiente FROM PRACTICANTE p WHERE p.estado = \'activo\' ' +
    'AND NOT EXISTS (' +
    'SELECT 1 FROM MOVIMIENTO c WHERE c.id_practicante = p.id_practicante ' +
    'AND c.tipo = \'cobro\' AND c.monto > 0 AND c.fecha >= ? AND c.fecha < ?' +
    ')',
    [inicio, fin]
  );
  return Number(filas[0].pendiente);
}

// True si ese practicante existe.
async function existePracticante(idPracticante) {
  const [filas] = await base.query(
    'SELECT id_practicante FROM PRACTICANTE WHERE id_practicante = ?',
    [idPracticante]
  );
  return filas.length > 0;
}

// Guarda un pago: sin practicante, con método y sin tocar la cuota.
async function insertarPago({ idUsuario, fecha, concepto, monto, metodo }) {
  await base.query(
    'INSERT INTO MOVIMIENTO (id_usuario, id_practicante, fecha, concepto, monto, metodo_pago, tipo) VALUES (?, NULL, ?, ?, ?, ?, ?)',
    [idUsuario, fecha, concepto, monto, metodo, 'pago']
  );
}

// Guarda un cobro y actualiza cuota_al_dia según los cobros del mes calendario.
async function insertarCobro({ idUsuario, idPracticante, fecha, concepto, monto, metodo }) {
  const conexion = await base.getConnection();
  try {
    await conexion.beginTransaction();
    await conexion.query(
      'INSERT INTO MOVIMIENTO (id_usuario, id_practicante, fecha, concepto, monto, metodo_pago, tipo) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [idUsuario, idPracticante, fecha, concepto, monto, metodo, 'cobro']
    );
    await conexion.query(
      'UPDATE PRACTICANTE SET cuota_al_dia = (' +
      'SELECT IF(COUNT(*) > 0, 1, 0) FROM MOVIMIENTO ' +
      'WHERE id_practicante = ? AND tipo = ? AND monto > 0 ' +
      "AND fecha >= DATE_FORMAT(CURDATE(), '%Y-%m-01') " +
      "AND fecha < DATE_ADD(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 1 MONTH)" +
      ') WHERE id_practicante = ?',
      [idPracticante, 'cobro', idPracticante]
    );
    await conexion.commit();
  } catch (error) {
    await conexion.rollback();
    throw error;
  } finally {
    conexion.release();
  }
}

module.exports = {
  existePracticante,
  guardarValorCuota,
  insertarCobro,
  insertarPago,
  leerValorCuota,
  listarPracticantes,
  montoEsperadoActivos,
  montoPendienteCuota,
  totalesDelPeriodo
};
