// Acá se arma la app: sesión, quién puede entrar, cada módulo y después el frontend.
const express = require('express');
const session = require('express-session');
const registrarEjercicios = require('./ejercicios/rutas');
const registrarCaja = require('./caja/rutas');
const { protegerRol, aplicarMantenimiento, prepararRespuesta } = require('./middleware/sesion');
const rutasSesion = require('./rutas/sesion');
const rutasAltas = require('./rutas/altas');
const rutasFichas = require('./rutas/fichas');
const rutasRutinas = require('./rutas/rutinas');
const rutasAsignaciones = require('./rutas/asignaciones');
const rutasAgenda = require('./rutas/agenda');
const rutasHorarios = require('./rutas/horarios');
const rutasSolicitudes = require('./rutas/solicitudes');
const rutasChat = require('./rutas/chat');
const rutasInicios = require('./rutas/inicios');
const fs = require('fs');
const paginas = require('./config/paginas');
const path = require('path');

const app = express();
app.use(express.urlencoded({ extended: false }));
app.use(session({
  secret: process.env.ATLAS_SESSION_SECRET || 'atlas-sesion',
  resave: false,
  saveUninitialized: false
}));
app.use(protegerRol, aplicarMantenimiento, prepararRespuesta);
registrarEjercicios(app);
registrarCaja(app);
app.use(rutasSesion);
app.use(rutasAltas);
app.use(rutasFichas);
app.use(rutasRutinas);
app.use(rutasAsignaciones);
app.use(rutasAgenda);
app.use(rutasHorarios);
app.use(rutasSolicitudes);
app.use(rutasChat);
app.use(rutasInicios);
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

module.exports = app;
