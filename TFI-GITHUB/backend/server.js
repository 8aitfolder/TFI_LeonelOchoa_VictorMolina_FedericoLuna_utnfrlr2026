// Publica las páginas, lee los formularios y consulta MySQL.
// Al ingresar, la sesión guarda id_usuario y rol.
const express = require('express');
const session = require('express-session');
const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');

const app = express();
const paginas = path.join(__dirname, '..', 'frontend');
const puerto = 3000;

// Lee los campos que envía un formulario.
app.use(express.urlencoded({ extended: false }));

// Prepara la sesión. No guarda id ni rol hasta que alguien ingrese.
app.use(session({
  secret: 'atlas-sesion',
  resave: false,
  saveUninitialized: false
}));

// Abre la base atlas. En esta máquina MySQL entra como root sin contraseña.
const base = mysql.createPool({
  host: 'localhost',
  user: 'root',
  password: process.env.MYSQL_PASSWORD || '',
  database: 'atlas'
});

// Sin sesión, una pantalla de rol vuelve al ingreso.
// Con otro rol, vuelve al menú de quien entró.
app.use((req, res, next) => {
  let pedido = '';
  if (req.path.startsWith('/administrador/')) pedido = 'administrador';
  if (req.path.startsWith('/entrenador/')) pedido = 'entrenador';
  if (req.path.startsWith('/practicante/')) pedido = 'practicante';
  if (pedido === '') {
    next();
    return;
  }
  if (!req.session.rol) {
    res.redirect('/');
    return;
  }
  if (req.session.rol !== pedido) {
    res.redirect('/' + req.session.rol + '/menu.html');
    return;
  }
  next();
});

// Abre el alta de practicante con la lista de entrenadores.
// Va antes de los archivos fijos: si no, el desplegable sale vacío.
app.get('/administrador/alta-practicante.html', async (req, res) => {
  try {
    await paginaPracticante(res, '');
  } catch (error) {
    res.status(500).send('<p>No se pudo leer la base. ' + texto(error.message) + '</p>');
  }
});

// Abre el cobro con la lista de practicantes.
app.get('/administrador/cobro.html', async (req, res) => {
  try {
    await paginaCobro(res, '');
  } catch (error) {
    res.status(500).send('<p>No se pudo leer la base. ' + texto(error.message) + '</p>');
  }
});

// Abre las fichas con los datos de practicantes y entrenadores.
app.get('/administrador/fichas.html', async (req, res) => {
  try {
    await paginaFichas(res);
  } catch (error) {
    res.status(500).send('<p>No se pudo leer la base. ' + texto(error.message) + '</p>');
  }
});

app.use(express.static(paginas));

// Abre el ingreso cuando el archivo ya existe. Mientras no está, abre el menú del entrenador.
app.get('/', (req, res) => {
  const ingreso = path.join(paginas, 'ingreso.html');
  if (fs.existsSync(ingreso)) {
    res.sendFile(ingreso);
    return;
  }
  res.sendFile(path.join(paginas, 'entrenador', 'menu.html'));
});

// Cierra la sesión y vuelve al ingreso.
app.get('/salir', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/');
  });
});

// Deja el texto del formulario como texto, para que no se interprete como HTML.
function texto(valor) {
  return String(valor)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// Vuelve a mostrar una página y deja el texto en el aviso.
function paginaConAviso(res, archivo, aviso) {
  const pagina = fs.readFileSync(archivo, 'utf8');
  res.send(pagina.replace(
    '<p id="aviso"></p>',
    '<p id="aviso">' + texto(aviso) + '</p>'
  ));
}

// Arma el alta de practicante con los entrenadores y el aviso.
async function paginaPracticante(res, aviso) {
  const [entrenadores] = await base.query(
    'SELECT e.id_entrenador, u.nombre FROM ENTRENADOR e JOIN USUARIO u ON u.id_usuario = e.id_usuario ORDER BY u.nombre'
  );
  let opciones = '';
  for (const fila of entrenadores) {
    opciones += '<option value="' + fila.id_entrenador + '">' + texto(fila.nombre) + '</option>';
  }
  let pagina = fs.readFileSync(path.join(paginas, 'administrador', 'alta-practicante.html'), 'utf8');
  pagina = pagina.replace(
    '<option value="">Elegir entrenador</option>',
    '<option value="">Elegir entrenador</option>' + opciones
  );
  if (aviso === '' && entrenadores.length === 0) {
    aviso = 'No hay entrenadores para elegir.';
  }
  res.send(pagina.replace(
    '<p id="aviso"></p>',
    '<p id="aviso">' + texto(aviso) + '</p>'
  ));
}

// Dice si la fecha del formulario es un día real, con año, mes y día.
function fechaValida(valor) {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor);
  if (!partes) return false;
  const anio = Number(partes[1]);
  const mes = Number(partes[2]);
  const dia = Number(partes[3]);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  return fecha.getUTCFullYear() === anio && fecha.getUTCMonth() === mes - 1 && fecha.getUTCDate() === dia;
}

// Arma el cobro con los practicantes y el aviso.
async function paginaCobro(res, aviso) {
  const [practicantes] = await base.query(
    'SELECT p.id_practicante, u.nombre FROM PRACTICANTE p JOIN USUARIO u ON u.id_usuario = p.id_usuario ORDER BY u.nombre'
  );
  let opciones = '';
  for (const fila of practicantes) {
    opciones += '<option value="' + fila.id_practicante + '">' + texto(fila.nombre) + '</option>';
  }
  let pagina = fs.readFileSync(path.join(paginas, 'administrador', 'cobro.html'), 'utf8');
  pagina = pagina.replace(
    '<option value="">Elegir practicante</option>',
    '<option value="">Elegir practicante</option>' + opciones
  );
  if (aviso === '' && practicantes.length === 0) {
    aviso = 'No hay practicantes para elegir.';
  }
  res.send(pagina.replace(
    '<p id="aviso"></p>',
    '<p id="aviso">' + texto(aviso) + '</p>'
  ));
}

// Devuelve el primer día del mes y el primero del mes siguiente.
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

// Arma las fichas de practicantes y entrenadores.
async function paginaFichas(res) {
  let pagina = fs.readFileSync(
    path.join(paginas, 'administrador', 'fichas.html'),
    'utf8'
  );

  const [practicantes] = await base.query(`
    SELECT
      p.id_practicante,
      u.nombre,
      p.estado,
      EXISTS (
        SELECT 1
        FROM MOVIMIENTO m
        WHERE m.id_practicante = p.id_practicante
          AND m.tipo = 'cobro'
          AND m.fecha >= DATE_FORMAT(CURDATE(), '%Y-%m-01')
          AND m.fecha < DATE_ADD(
            DATE_FORMAT(CURDATE(), '%Y-%m-01'),
            INTERVAL 1 MONTH
          )
      ) AS cuota_al_dia
    FROM PRACTICANTE p
    JOIN USUARIO u ON u.id_usuario = p.id_usuario
    ORDER BY u.nombre
  `);

  const [turnosAceptados] = await base.query(`
    SELECT
      s.id_practicante,
      t.dia,
      TIME_FORMAT(t.hora, '%H:%i') AS hora
    FROM SOLICITUD s
    JOIN TURNO t ON t.id_turno = s.id_turno
    WHERE s.estado = 'aceptada'
    ORDER BY t.dia, t.hora
  `);

  let filasPracticantes = '';

  for (const fila of practicantes) {
    const turnos = turnosAceptados
      .filter(t => t.id_practicante === fila.id_practicante)
      .map(t => texto(t.dia) + ' ' + texto(t.hora))
      .join('<br>');

    filasPracticantes +=
      '<tr>' +
        '<td>' + texto(fila.nombre) + '</td>' +
        '<td>' + texto(fila.estado) + '</td>' +
        '<td>' + (turnos || 'Sin turno aceptado') + '</td>' +
        '<td>' + (fila.cuota_al_dia ? 'Sí' : 'No') + '</td>' +
      '</tr>';
  }

  if (practicantes.length === 0) {
    filasPracticantes =
      '<tr><td colspan="4">No hay practicantes registrados.</td></tr>';
  }

  pagina = pagina.replace(
    '<tbody id="lista-practicantes"></tbody>',
    '<tbody id="lista-practicantes">' +
      filasPracticantes +
    '</tbody>'
  );

   const [entrenadores] = await base.query(`
    SELECT
      e.id_entrenador,
      u.nombre,
      (
        SELECT COUNT(*)
        FROM PRACTICANTE p
        WHERE p.id_entrenador = e.id_entrenador
      ) AS cantidad_practicantes
    FROM ENTRENADOR e
    JOIN USUARIO u ON u.id_usuario = e.id_usuario
    ORDER BY u.nombre
  `);

  const [horarios] = await base.query(`
    SELECT
      id_entrenador,
      dia,
      TIME_FORMAT(hora, '%H:%i') AS hora,
      tipo
    FROM TURNO
    ORDER BY dia, hora
  `);

  let filasEntrenadores = '';

  for (const fila of entrenadores) {
    const turnos = horarios
      .filter(t => t.id_entrenador === fila.id_entrenador)
      .map(t => texto(t.dia) + ' ' + texto(t.hora) +
        ' (' + texto(t.tipo) + ')')
      .join('<br>');

    filasEntrenadores +=
      '<tr>' +
        '<td>' + texto(fila.nombre) + '</td>' +
        '<td>' + (turnos || 'Sin horarios') + '</td>' +
        '<td>' + fila.cantidad_practicantes + '</td>' +
      '</tr>';
  }

  if (entrenadores.length === 0) {
    filasEntrenadores =
      '<tr><td colspan="3">No hay entrenadores registrados.</td></tr>';
  }

  pagina = pagina.replace(
    '<tbody id="lista-entrenadores"></tbody>',
    '<tbody id="lista-entrenadores">' +
      filasEntrenadores +
    '</tbody>'
  );

  res.send(pagina);
}

// Arma el mes con la suma de cobros, la de pagos y la resta.
async function paginaMes(res, pedido) {
  let pagina = fs.readFileSync(path.join(paginas, 'administrador', 'mes.html'), 'utf8');
  const periodo = periodoMes(pedido);
  if (!periodo) {
    res.send(pagina.replace(
      '<span id="resultado"></span>',
      '<span id="resultado">El mes no es válido.</span>'
    ));
    return;
  }
  const [filas] = await base.query(
    'SELECT COALESCE(SUM(CASE WHEN tipo = ? THEN monto ELSE 0 END), 0) AS cobros, ' +
    'COALESCE(SUM(CASE WHEN tipo = ? THEN monto ELSE 0 END), 0) AS pagos ' +
    'FROM MOVIMIENTO WHERE fecha >= ? AND fecha < ?',
    ['cobro', 'pago', periodo.inicio, periodo.fin]
  );
  const cobros = Number(filas[0].cobros);
  const pagos = Number(filas[0].pagos);
  const resta = Math.round(cobros * 100) - Math.round(pagos * 100);
  let resultado = (resta / 100).toFixed(2);
  if (resta > 0) resultado += '. El período cierra en positivo.';
  pagina = pagina.replace(
    '<input id="mes" name="mes" type="month" required>',
    '<input id="mes" name="mes" type="month" value="' + periodo.valor + '" required>'
  );
  pagina = pagina.replace('<span id="cobros"></span>', '<span id="cobros">' + (Math.round(cobros * 100) / 100).toFixed(2) + '</span>');
  pagina = pagina.replace('<span id="pagos"></span>', '<span id="pagos">' + (Math.round(pagos * 100) / 100).toFixed(2) + '</span>');
  pagina = pagina.replace('<span id="resultado"></span>', '<span id="resultado">' + texto(resultado) + '</span>');
  res.send(pagina);
}

// Compara usuario, contraseña y correo con USUARIO.
// El campo usuario del formulario es la columna nombre.
// Si coincide, abre el menú del rol. Si no, deja el aviso en el ingreso.
app.post('/ingreso', async (req, res) => {
  const usuario = String(req.body.usuario || '').trim();
  const contrasena = String(req.body.contrasena || '');
  const correo = String(req.body.correo || '').trim();
  try {
    const [filas] = await base.query(
      'SELECT id_usuario, rol FROM USUARIO WHERE nombre = ? AND correo = ? AND contrasena = ?',
      [usuario, correo, contrasena]
    );
    if (filas.length === 0) {
      const pagina = fs.readFileSync(path.join(paginas, 'ingreso.html'), 'utf8');
      res.send(pagina.replace(
        '<p id="aviso"></p>',
        '<p id="aviso">Usuario, contraseña o correo no coinciden.</p>'
      ));
      return;
    }
    req.session.id_usuario = filas[0].id_usuario;
    req.session.rol = filas[0].rol;
    res.redirect('/' + filas[0].rol + '/menu.html');
  } catch (error) {
    res.status(500).send('<p>No se pudo leer la base. ' + error.message + '</p>');
  }
});

// Crea otro administrador con nombre, correo y contraseña.
// Si el correo ya existe, el aviso queda en la misma página.
app.post('/administrador/alta-administrador', async (req, res) => {
  const nombre = String(req.body.nombre || '').trim();
  const correo = String(req.body.correo || '').trim();
  const contrasena = String(req.body.contrasena || '');
  const archivo = path.join(paginas, 'administrador', 'alta-administrador.html');
  if (nombre === '' || correo === '' || contrasena === '') {
    paginaConAviso(res, archivo, 'Faltan nombre, correo o contraseña.');
    return;
  }
  try {
    await base.query(
      'INSERT INTO USUARIO (nombre, correo, contrasena, rol) VALUES (?, ?, ?, ?)',
      [nombre, correo, contrasena, 'administrador']
    );
    paginaConAviso(res, archivo, 'Quedó guardado.');
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      paginaConAviso(res, archivo, 'Ese correo ya está usado.');
      return;
    }
    res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
  }
});

// Crea el usuario entrenador y su fila en ENTRENADOR.
// Las dos filas se escriben juntas: si una falla, no queda la otra.
app.post('/administrador/alta-entrenador', async (req, res) => {
  const nombre = String(req.body.nombre || '').trim();
  const correo = String(req.body.correo || '').trim();
  const contrasena = String(req.body.contrasena || '');
  const archivo = path.join(paginas, 'administrador', 'alta-entrenador.html');
  if (nombre === '' || correo === '' || contrasena === '') {
    paginaConAviso(res, archivo, 'Faltan nombre, correo o contraseña.');
    return;
  }
  const conexion = await base.getConnection();
  try {
    await conexion.beginTransaction();
    const [resultado] = await conexion.query(
      'INSERT INTO USUARIO (nombre, correo, contrasena, rol) VALUES (?, ?, ?, ?)',
      [nombre, correo, contrasena, 'entrenador']
    );
    await conexion.query(
      'INSERT INTO ENTRENADOR (id_usuario) VALUES (?)',
      [resultado.insertId]
    );
    await conexion.commit();
    paginaConAviso(res, archivo, 'Quedó guardado.');
  } catch (error) {
    await conexion.rollback();
    if (error.code === 'ER_DUP_ENTRY') {
      paginaConAviso(res, archivo, 'Ese correo ya está usado.');
      return;
    }
    res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
  } finally {
    conexion.release();
  }
});

// Crea el usuario practicante y su fila en PRACTICANTE.
// Las dos filas se escriben juntas: si una falla, no queda la otra.
app.post('/administrador/alta-practicante', async (req, res) => {
  const nombre = String(req.body.nombre || '').trim();
  const correo = String(req.body.correo || '').trim();
  const contrasena = String(req.body.contrasena || '');
  const estado = String(req.body.estado || '');
  const idEntrenador = Number(req.body.id_entrenador);
  if (nombre === '' || correo === '' || contrasena === '') {
    await paginaPracticante(res, 'Faltan nombre, correo o contraseña.');
    return;
  }
  if (estado !== 'activo' && estado !== 'inactivo') {
    await paginaPracticante(res, 'El estado tiene que ser activo o inactivo.');
    return;
  }
  if (!Number.isInteger(idEntrenador) || idEntrenador <= 0) {
    await paginaPracticante(res, 'Elegí un entrenador.');
    return;
  }
  const conexion = await base.getConnection();
  try {
    const [existe] = await conexion.query(
      'SELECT id_entrenador FROM ENTRENADOR WHERE id_entrenador = ?',
      [idEntrenador]
    );
    if (existe.length === 0) {
      await paginaPracticante(res, 'Ese entrenador no está.');
      return;
    }
    await conexion.beginTransaction();
    const [resultado] = await conexion.query(
      'INSERT INTO USUARIO (nombre, correo, contrasena, rol) VALUES (?, ?, ?, ?)',
      [nombre, correo, contrasena, 'practicante']
    );
    await conexion.query(
      'INSERT INTO PRACTICANTE (id_usuario, id_entrenador, estado) VALUES (?, ?, ?)',
      [resultado.insertId, idEntrenador, estado]
    );
    await conexion.commit();
    await paginaPracticante(res, 'Quedó guardado.');
  } catch (error) {
    await conexion.rollback();
    if (error.code === 'ER_DUP_ENTRY') {
      await paginaPracticante(res, 'Ese correo ya está usado.');
      return;
    }
    res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
  } finally {
    conexion.release();
  }
});

// Guarda un cobro del practicante y actualiza si la cuota está al día.
// La fila y la cuota se escriben juntas: si una falla, no queda la otra.
app.post('/administrador/cobro', async (req, res) => {
  const idPracticante = Number(req.body.id_practicante);
  const fecha = String(req.body.fecha || '');
  const concepto = String(req.body.concepto || '').trim();
  const monto = Number(req.body.monto);
  if (!Number.isInteger(idPracticante) || idPracticante <= 0) {
    await paginaCobro(res, 'Elegí un practicante.');
    return;
  }
  if (!fechaValida(fecha)) {
    await paginaCobro(res, 'La fecha no es válida.');
    return;
  }
  if (concepto === '' || concepto.length > 160) {
    await paginaCobro(res, 'El concepto es obligatorio y llega hasta 160 caracteres.');
    return;
  }
  if (!Number.isFinite(monto) || monto < 0 || monto > 99999999.99) {
    await paginaCobro(res, 'El monto tiene que ser un número de 0 o más.');
    return;
  }
  const conexion = await base.getConnection();
  try {
    const [existe] = await conexion.query(
      'SELECT id_practicante FROM PRACTICANTE WHERE id_practicante = ?',
      [idPracticante]
    );
    if (existe.length === 0) {
      await paginaCobro(res, 'Ese practicante no está.');
      return;
    }
    await conexion.beginTransaction();
    await conexion.query(
      'INSERT INTO MOVIMIENTO (id_usuario, id_practicante, fecha, concepto, monto, tipo) VALUES (?, ?, ?, ?, ?, ?)',
      [req.session.id_usuario, idPracticante, fecha, concepto, monto, 'cobro']
    );
    await conexion.query(
      'UPDATE PRACTICANTE SET cuota_al_dia = (' +
      'SELECT IF(COUNT(*) > 0, 1, 0) FROM MOVIMIENTO ' +
      'WHERE id_practicante = ? AND tipo = ? ' +
      "AND fecha >= DATE_FORMAT(CURDATE(), '%Y-%m-01') " +
      "AND fecha < DATE_ADD(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 1 MONTH)" +
      ') WHERE id_practicante = ?',
      [idPracticante, 'cobro', idPracticante]
    );
    await conexion.commit();
    await paginaCobro(res, 'Quedó guardado.');
  } catch (error) {
    await conexion.rollback();
    res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
  } finally {
    conexion.release();
  }
});

// Guarda un pago sin practicante. El detalle queda en el concepto.
// No cambia la cuota.
app.post('/administrador/pago', async (req, res) => {
  const fecha = String(req.body.fecha || '');
  const concepto = String(req.body.concepto || '').trim();
  const monto = Number(req.body.monto);
  const archivo = path.join(paginas, 'administrador', 'pago.html');
  if (!fechaValida(fecha)) {
    paginaConAviso(res, archivo, 'La fecha no es válida.');
    return;
  }
  if (concepto === '' || concepto.length > 160) {
    paginaConAviso(res, archivo, 'El concepto es obligatorio y llega hasta 160 caracteres.');
    return;
  }
  if (!Number.isFinite(monto) || monto < 0 || monto > 99999999.99) {
    paginaConAviso(res, archivo, 'El monto tiene que ser un número de 0 o más.');
    return;
  }
  try {
    await base.query(
      'INSERT INTO MOVIMIENTO (id_usuario, id_practicante, fecha, concepto, monto, tipo) VALUES (?, ?, ?, ?, ?, ?)',
      [req.session.id_usuario, null, fecha, concepto, monto, 'pago']
    );
    paginaConAviso(res, archivo, 'Quedó guardado.');
  } catch (error) {
    res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
  }
});

// Muestra cobros, pagos y la resta del mes elegido.
app.get('/administrador/mes', async (req, res) => {
  try {
    if (!req.query.mes) {
      res.sendFile(path.join(paginas, 'administrador', 'mes.html'));
      return;
    }
    await paginaMes(res, String(req.query.mes));
  } catch (error) {
    res.status(500).send('<p>No se pudo leer la base. ' + texto(error.message) + '</p>');
  }
});

// Recibe nombre y detalle del formulario de ejercicios.
// Pregunta cuántas filas hay en USUARIO para comprobar que la base responde.
app.post('/entrenador/ejercicios', async (req, res) => {
  const nombre = req.body.nombre;
  const detalle = req.body.detalle;
  try {
    const [filas] = await base.query('SELECT COUNT(*) AS cantidad FROM USUARIO');
    const cantidad = filas[0].cantidad;
    res.send(
      '<p>Llegó el formulario. Nombre: ' + texto(nombre) + '. Detalle: ' + texto(detalle) + '.</p>' +
      '<p>En USUARIO hay ' + cantidad + ' persona(s).</p>' +
      '<p><a href="/entrenador/ejercicios.html">Volver</a></p>'
    );
  } catch (error) {
    res.status(500).send('<p>No se pudo leer la base. ' + error.message + '</p>');
  }
});

app.listen(puerto, () => {
  console.log('Atlas publica las páginas en http://localhost:' + puerto);
});