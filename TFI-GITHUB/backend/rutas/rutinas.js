// Crear rutina, meter ejercicios, subirlos, bajarlos o sacarlos.
const rutas = require('express').Router();
const base = require('../config/base');
const { entrenadorDeSesion } = require('../comun/entrenador');
const { paginaRutina, paginaRutinaPracticante } = require('../vistas/rutinas');

// Abre las rutinas del entrenador de la sesión.
rutas.get('/entrenador/rutina.html', async (req, res) => {
  try {
    const avisos = {
     creada: 'Quedó guardada.',
     agregado: 'Quedó agregado.',
     movido: 'Quedó movido.',
     eliminado: 'Quedó afuera.',
     primero: 'Ya está primero.',
     ultimo: 'Ya está último.'
   };

    const aviso = Object.hasOwn(avisos, req.query.aviso)
      ? avisos[req.query.aviso]
      : '';

    await paginaRutina(req, res, aviso);
  } catch (error) {
    console.error(error);
    res.status(500).send('<p>No se pudo leer la base.</p>');
  }
});

// Abre las rutinas asignadas al practicante de la sesión.
rutas.get('/practicante/rutina.html', async (req, res) => {
  try {
    await paginaRutinaPracticante(req, res);
  } catch (error) {
    console.error(error);
    res.status(500).send('<p>No se pudo leer la base.</p>');
  }
});

// Crea la rutina sin practicante. Los consejos se guardan solo si el tick vino marcado.
rutas.post('/entrenador/rutina', async (req, res) => {
  const nombre = String(req.body.nombre || '').trim();
  const quiereConsejos = req.body.consejos === 'si';
  let alimentacion = '';
  let descanso = '';
  if (nombre === '' || nombre.length > 80) {
    await paginaRutina(req, res, 'Falta el nombre.');
    return;
  }
  if (quiereConsejos) {
    alimentacion = String(req.body.alimentacion || '').trim();
    descanso = String(req.body.descanso_cuidado || '').trim();
    if (alimentacion === '' || alimentacion.length > 255 || descanso === '' || descanso.length > 255) {
      await paginaRutina(req, res, 'Faltan la alimentación o el descanso.');
      return;
    }
  }
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  if (idEntrenador === null) {
    await paginaRutina(req, res, 'Esta sesión no tiene entrenador.');
    return;
  }
  try {
    const [existentes] = await base.query(
      'SELECT id_rutina FROM RUTINA WHERE id_entrenador = ? AND nombre = ?',
      [idEntrenador, nombre]
    );

    if (existentes.length > 0) {
      await paginaRutina(req, res, 'Ya existe una rutina con ese nombre.');
      return;
    }

    await base.query(
      'INSERT INTO RUTINA (id_entrenador, nombre, alimentacion, descanso_cuidado) VALUES (?, ?, ?, ?)',
      [idEntrenador, nombre, alimentacion, descanso]
    );
    res.redirect(303, '/entrenador/rutina.html?aviso=creada');
  } catch (error) {
    console.error(error);
    res.status(500).send('<p>No se pudo guardar.</p>');
  }
});

// Agrega un ejercicio de este entrenador a una rutina suya.
rutas.post('/entrenador/rutina/ejercicio', async (req, res) => {
  const idRutina = Number(req.body.id_rutina);
  const idEjercicio = Number(req.body.id_ejercicio);
  const orden = Number(req.body.orden);
  const series = Number(req.body.series);
  const repeticiones = Number(req.body.repeticiones);
  if (!Number.isInteger(idRutina) || idRutina <= 0 || !Number.isInteger(idEjercicio) || idEjercicio <= 0) {
    await paginaRutina(req, res, 'Elegí una rutina y un ejercicio.');
    return;
  }
  if (!Number.isInteger(orden) || orden < 1 || !Number.isInteger(series) || series < 1 || !Number.isInteger(repeticiones) || repeticiones < 1) {
    await paginaRutina(req, res, 'Orden, series y repeticiones tienen que ser 1 o más.');
    return;
  }
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  if (idEntrenador === null) {
    await paginaRutina(req, res, 'Esta sesión no tiene entrenador.');
    return;
  }
  try {
    const [rutina] = await base.query(
      'SELECT id_rutina FROM RUTINA WHERE id_rutina = ? AND id_entrenador = ?',
      [idRutina, idEntrenador]
    );
    const [ejercicio] = await base.query(
      'SELECT id_ejercicio FROM EJERCICIO WHERE id_ejercicio = ? AND (id_entrenador = ? OR id_entrenador IS NULL)',
      [idEjercicio, idEntrenador]
    );
    if (rutina.length === 0 || ejercicio.length === 0) {
      await paginaRutina(req, res, 'La rutina o el ejercicio no son de este entrenador.');
      return;
    }
    const [ocupado] = await base.query(
      'SELECT id_ejercicio FROM RUTINA_EJERCICIO WHERE id_rutina = ? AND orden = ?',
      [idRutina, orden]
    );
    if (ocupado.length > 0) {
      await paginaRutina(req, res, 'Ese orden ya está usado.');
      return;
    }
    await base.query(
      'INSERT INTO RUTINA_EJERCICIO (id_rutina, id_ejercicio, orden, series, repeticiones) VALUES (?, ?, ?, ?, ?)',
      [idRutina, idEjercicio, orden, series, repeticiones]
    );
    res.redirect(303, '/entrenador/rutina.html?aviso=agregado');
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      await paginaRutina(req, res, 'Ese ejercicio ya está en la rutina.');
      return;
    }
    console.error(error);
    res.status(500).send('<p>No se pudo guardar.</p>');
  }
});

// Cambia el orden con el ejercicio anterior o el siguiente de la misma rutina.
async function moverEjercicio(req, res, sentido) {
  const idRutina = Number(req.body.id_rutina);
  const idEjercicio = Number(req.body.id_ejercicio);
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  if (idEntrenador === null) {
    await paginaRutina(req, res, 'Esta sesión no tiene entrenador.');
    return;
  }
  const conexion = await base.getConnection();
  try {
    const [actual] = await conexion.query(
      'SELECT re.orden FROM RUTINA_EJERCICIO re JOIN RUTINA r ON r.id_rutina = re.id_rutina ' +
      'WHERE re.id_rutina = ? AND re.id_ejercicio = ? AND r.id_entrenador = ?',
      [idRutina, idEjercicio, idEntrenador]
    );
    if (actual.length === 0) {
      await paginaRutina(req, res, 'Ese ejercicio no está en la rutina.');
      return;
    }
    const comparacion = sentido === 'subir' ? '<' : '>';
    const direccion = sentido === 'subir' ? 'DESC' : 'ASC';
    const [vecino] = await conexion.query(
      'SELECT id_ejercicio, orden FROM RUTINA_EJERCICIO WHERE id_rutina = ? AND orden ' + comparacion + ' ? ORDER BY orden ' + direccion + ' LIMIT 1',
      [idRutina, actual[0].orden]
    );
    if (vecino.length === 0) {
      const aviso = sentido === 'subir' ? 'primero' : 'ultimo';
      res.redirect(303, '/entrenador/rutina.html?aviso=' + aviso);
      return;
    }
    await conexion.beginTransaction();
    await conexion.query(
      'UPDATE RUTINA_EJERCICIO SET orden = ? WHERE id_rutina = ? AND id_ejercicio = ?',
      [vecino[0].orden, idRutina, idEjercicio]
    );
    await conexion.query(
      'UPDATE RUTINA_EJERCICIO SET orden = ? WHERE id_rutina = ? AND id_ejercicio = ?',
      [actual[0].orden, idRutina, vecino[0].id_ejercicio]
    );
    await conexion.commit();
    res.redirect(303, '/entrenador/rutina.html?aviso=movido');
  } catch (error) {
    await conexion.rollback();
    console.error(error);
    res.status(500).send('<p>No se pudo guardar.</p>');
  } finally {
    conexion.release();
  }
}

rutas.post('/entrenador/rutina/ejercicio/subir', async (req, res) => {
  await moverEjercicio(req, res, 'subir');
});

rutas.post('/entrenador/rutina/ejercicio/bajar', async (req, res) => {
  await moverEjercicio(req, res, 'bajar');
});

// Saca el ejercicio de la rutina. No borra el ejercicio ni la rutina.
rutas.post('/entrenador/rutina/ejercicio/sacar', async (req, res) => {
  const idRutina = Number(req.body.id_rutina);
  const idEjercicio = Number(req.body.id_ejercicio);
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  if (idEntrenador === null) {
    await paginaRutina(req, res, 'Esta sesión no tiene entrenador.');
    return;
  }
  try {
    const [resultado] = await base.query(
      'DELETE re FROM RUTINA_EJERCICIO re JOIN RUTINA r ON r.id_rutina = re.id_rutina ' +
      'WHERE re.id_rutina = ? AND re.id_ejercicio = ? AND r.id_entrenador = ?',
      [idRutina, idEjercicio, idEntrenador]
    );
    if (resultado.affectedRows === 0) {
      await paginaRutina(req, res, 'Ese ejercicio no está en la rutina.');
      return;
    }
    res.redirect(303, '/entrenador/rutina.html?aviso=eliminado');
  } catch (error) {
    console.error(error);
    res.status(500).send('<p>No se pudo guardar.</p>');
  }
});

module.exports = rutas;
