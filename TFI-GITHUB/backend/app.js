// Acá se arma la app: sesión, quién puede entrar, cada módulo y después el frontend.
const express = require('express');
const session = require('express-session');
const registrarEjercicios = require('./ejercicios/rutas');
const registrarCaja = require('./caja/rutas');
const registrarSesion = require('./sesion/rutas');
const registrarAltas = require('./altas/rutas');
const registrarInicios = require('./inicios/rutas');
const registrarAsignaciones = require('./asignaciones/rutas');
const registrarAgenda = require('./agenda/rutas');
const registrarFichas = require('./fichas/rutas');
const registrarRutinas = require('./rutinas/rutas');
const registrarHorarios = require('./horarios/rutas');
const registrarSolicitudes = require('./solicitudes/rutas');
const registrarChat = require('./chat/rutas');
const { protegerRol, aplicarMantenimiento, prepararRespuesta } = require('./middleware/sesion');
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
registrarSesion(app);
registrarAltas(app);
registrarInicios(app);
registrarAsignaciones(app);
registrarAgenda(app);
registrarFichas(app);
registrarRutinas(app);
registrarHorarios(app);
registrarSolicitudes(app);
registrarChat(app);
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
