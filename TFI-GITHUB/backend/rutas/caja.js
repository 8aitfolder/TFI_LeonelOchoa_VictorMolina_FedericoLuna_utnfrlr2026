// Registro de cobros y pagos y consulta del mes.
const rutas = require('express').Router();
const base = require('../config/base');
const { fechaValida, montoValido } = require('../servicios/caja');
const { paginaCaja } = require('../vistas/caja');

// Abre la caja: cobro, pago o resultado del mes.
rutas.get('/administrador/caja.html', async (req, res) => {
  try {
    const avisos = {
      guardado: 'Quedó guardado.',
      practicante: 'Elegí un practicante.',
      fecha: 'La fecha no es válida.',
      concepto: 'El concepto es obligatorio y llega hasta 160 caracteres.',
      metodo: 'Elegí un método.',
      monto: 'El monto tiene que ser mayor que 0.',
      falta: 'Ese practicante no está.',
      lista: 'No hay practicantes para elegir.',
      mes: 'El mes no es válido.'
    };
    const aviso = Object.hasOwn(avisos, req.query.aviso) ? avisos[req.query.aviso] : '';
    await paginaCaja(res, aviso, req.query.mes ? String(req.query.mes) : '');
  } catch (error) {
    console.error(error);
    res.status(500).send('<p>No se pudo leer la base.</p>');
  }
});

rutas.get('/administrador/cobro.html', (req, res) => {
  res.redirect(303, '/administrador/caja.html#cobro');
});

rutas.get('/administrador/pago.html', (req, res) => {
  res.redirect(303, '/administrador/caja.html#pago');
});

rutas.get('/administrador/mes.html', (req, res) => {
  let destino = '/administrador/caja.html';
  if (req.query.mes) destino += '?mes=' + encodeURIComponent(String(req.query.mes));
  res.redirect(303, destino + '#mes');
});

// Métodos de pago que admite un cobro.
function metodosDePago() {
  return ['efectivo', 'transferencia', 'debito', 'credito', 'mercado pago'];
}

// Guarda un cobro o un pago. El cobro pide practicante y método y actualiza la cuota.
// El pago va sin practicante y sin método; no toca la cuota.
async function guardarCaja(req, res) {
  const tipo = String(req.body.tipo || '') === 'pago' ? 'pago' : 'cobro';
  const fecha = String(req.body.fecha || '');
  const concepto = String(req.body.concepto || '').trim();
  const monto = Number(req.body.monto);
  const destino = '/administrador/caja.html?aviso=';
  const ancla = tipo === 'pago' ? '#pago' : '#cobro';
  if (!fechaValida(fecha)) {
    res.redirect(303, destino + 'fecha' + ancla);
    return;
  }
  if (concepto === '' || concepto.length > 160) {
    res.redirect(303, destino + 'concepto' + ancla);
    return;
  }
  if (!montoValido(monto)) {
    res.redirect(303, destino + 'monto' + ancla);
    return;
  }

  if (tipo === 'pago') {
    try {
      await base.query(
        'INSERT INTO MOVIMIENTO (id_usuario, id_practicante, fecha, concepto, monto, metodo_pago, tipo) VALUES (?, NULL, ?, ?, ?, NULL, ?)',
        [req.session.id_usuario, fecha, concepto, monto, 'pago']
      );
      res.redirect(303, destino + 'guardado' + ancla);
    } catch (error) {
      console.error(error);
      res.status(500).send('<p>No se pudo guardar.</p>');
    }
    return;
  }

  const metodo = String(req.body.metodo_pago || '');
  const idPracticante = Number(req.body.id_practicante);
  if (!Number.isInteger(idPracticante) || idPracticante <= 0) {
    res.redirect(303, destino + 'practicante' + ancla);
    return;
  }
  if (!metodosDePago().includes(metodo)) {
    res.redirect(303, destino + 'metodo' + ancla);
    return;
  }
  const conexion = await base.getConnection();
  try {
    const [existe] = await conexion.query(
      'SELECT id_practicante FROM PRACTICANTE WHERE id_practicante = ?',
      [idPracticante]
    );
    if (existe.length === 0) {
      res.redirect(303, destino + 'falta' + ancla);
      return;
    }
    await conexion.beginTransaction();
    await conexion.query(
      'INSERT INTO MOVIMIENTO (id_usuario, id_practicante, fecha, concepto, monto, metodo_pago, tipo) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [req.session.id_usuario, idPracticante, fecha, concepto, monto, metodo, 'cobro']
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
    res.redirect(303, destino + 'guardado' + ancla);
  } catch (error) {
    await conexion.rollback();
    console.error(error);
    res.status(500).send('<p>No se pudo guardar.</p>');
  } finally {
    conexion.release();
  }
}

rutas.post('/administrador/caja', async (req, res) => {
  await guardarCaja(req, res);
});

rutas.post('/administrador/cobro', async (req, res) => {
  req.body.tipo = 'cobro';
  await guardarCaja(req, res);
});

rutas.post('/administrador/pago', async (req, res) => {
  req.body.tipo = 'pago';
  await guardarCaja(req, res);
});

rutas.get('/administrador/mes', (req, res) => {
  let destino = '/administrador/caja.html';
  if (req.query.mes) destino += '?mes=' + encodeURIComponent(String(req.query.mes));
  res.redirect(303, destino + '#mes');
});

module.exports = rutas;
