// Altas de administrador, entrenador y practicante. Las URLs viejas también caen acá.
const rutas = require('express').Router();
const base = require('../config/base');
const { paginaAlta } = require('../vistas/alta');

// Abre el alta unificado. Las pantallas viejas vuelven acá.
rutas.get('/administrador/alta.html', async (req, res) => {
  try {
    const avisos = {
      guardado: 'Quedó guardado.',
      falta: 'Faltan nombre, correo o contraseña.',
      tipo: 'Elegí el tipo.',
      estado: 'El estado tiene que ser activo o inactivo.',
      entrenador: 'Elegí un entrenador.',
      sin_entrenador: 'Ese entrenador no está.',
      correo: 'Ese correo ya está usado.',
      sin_lista: 'No hay entrenadores para elegir.'
    };
    const aviso = Object.hasOwn(avisos, req.query.aviso) ? avisos[req.query.aviso] : '';
    const rol = ['administrador', 'entrenador', 'practicante'].includes(String(req.query.rol || ''))
      ? req.query.rol
      : '';
    await paginaAlta(res, aviso, rol);
  } catch (error) {
    console.error(error);
    res.status(500).send('<p>No se pudo leer la base.</p>');
  }
});

rutas.get('/administrador/alta-administrador.html', (req, res) => {
  res.redirect(303, '/administrador/alta.html?rol=administrador');
});

rutas.get('/administrador/alta-entrenador.html', (req, res) => {
  res.redirect(303, '/administrador/alta.html?rol=entrenador');
});

rutas.get('/administrador/alta-practicante.html', (req, res) => {
  res.redirect(303, '/administrador/alta.html?rol=practicante');
});

function destinoAlta(aviso, rol) {
  let destino = '/administrador/alta.html?aviso=' + encodeURIComponent(aviso);
  if (rol) destino += '&rol=' + encodeURIComponent(rol);
  return destino;
}

// Crea administrador, entrenador o practicante según el tipo elegido.
async function guardarAltaUnificada(req, res) {
  const rol = String(req.body.rol || '');
  const nombre = String(req.body.nombre || '').trim();
  const correo = String(req.body.correo || '').trim();
  const contrasena = String(req.body.contrasena || '');
  if (rol !== 'administrador' && rol !== 'entrenador' && rol !== 'practicante') {
    res.redirect(303, destinoAlta('tipo', ''));
    return;
  }
  if (nombre === '' || correo === '' || contrasena === '') {
    res.redirect(303, destinoAlta('falta', rol));
    return;
  }
  if (rol === 'administrador') {
    try {
      await base.query(
        'INSERT INTO USUARIO (nombre, correo, contrasena, rol) VALUES (?, ?, ?, ?)',
        [nombre, correo, contrasena, 'administrador']
      );
      res.redirect(303, destinoAlta('guardado', rol));
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') {
        res.redirect(303, destinoAlta('correo', rol));
        return;
      }
      console.error(error);
      res.status(500).send('<p>No se pudo guardar.</p>');
    }
    return;
  }
  if (rol === 'entrenador') {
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
      res.redirect(303, destinoAlta('guardado', rol));
    } catch (error) {
      await conexion.rollback();
      if (error.code === 'ER_DUP_ENTRY') {
        res.redirect(303, destinoAlta('correo', rol));
        return;
      }
      console.error(error);
      res.status(500).send('<p>No se pudo guardar.</p>');
    } finally {
      conexion.release();
    }
    return;
  }
  const estado = String(req.body.estado || '');
  const idEntrenador = Number(req.body.id_entrenador);
  if (estado !== 'activo' && estado !== 'inactivo') {
    res.redirect(303, destinoAlta('estado', rol));
    return;
  }
  if (!Number.isInteger(idEntrenador) || idEntrenador <= 0) {
    res.redirect(303, destinoAlta('entrenador', rol));
    return;
  }
  const conexion = await base.getConnection();
  try {
    const [existe] = await conexion.query(
      'SELECT id_entrenador FROM ENTRENADOR WHERE id_entrenador = ?',
      [idEntrenador]
    );
    if (existe.length === 0) {
      res.redirect(303, destinoAlta('sin_entrenador', rol));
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
    res.redirect(303, destinoAlta('guardado', rol));
  } catch (error) {
    await conexion.rollback();
    if (error.code === 'ER_DUP_ENTRY') {
      res.redirect(303, destinoAlta('correo', rol));
      return;
    }
    console.error(error);
    res.status(500).send('<p>No se pudo guardar.</p>');
  } finally {
    conexion.release();
  }
}

rutas.post('/administrador/alta', async (req, res) => {
  await guardarAltaUnificada(req, res);
});

// Las rutas viejas de alta siguen y fijan el tipo.
rutas.post('/administrador/alta-administrador', async (req, res) => {
  req.body.rol = 'administrador';
  await guardarAltaUnificada(req, res);
});

rutas.post('/administrador/alta-entrenador', async (req, res) => {
  req.body.rol = 'entrenador';
  await guardarAltaUnificada(req, res);
});

rutas.post('/administrador/alta-practicante', async (req, res) => {
  req.body.rol = 'practicante';
  await guardarAltaUnificada(req, res);
});

module.exports = rutas;
