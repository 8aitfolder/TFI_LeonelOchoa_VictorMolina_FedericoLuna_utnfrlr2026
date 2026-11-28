// Publica las páginas, lee los formularios y consulta MySQL.
// La sesión queda vacía: todavía nadie ingresó.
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

// Deja el texto del formulario como texto, para que no se interprete como HTML.
function texto(valor) {
  return String(valor)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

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
