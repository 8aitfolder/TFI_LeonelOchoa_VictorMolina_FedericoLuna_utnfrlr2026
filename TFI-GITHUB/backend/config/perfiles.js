// Deja creados leonel_admin, leonel_entrenador y leonel_practicante.
// La clave sale de ATLAS_LEONEL_CLAVE. El practicante queda a cargo de leonel_entrenador.
const base = require('./base');

async function asegurarUsuario(nombre, rol, clave) {
  const correo = nombre + '@atlas.local';
  const [filas] = await base.query(
    'SELECT id_usuario FROM USUARIO WHERE nombre = ? OR correo = ?',
    [nombre, correo]
  );
  if (filas.length === 0) {
    const [alta] = await base.query(
      'INSERT INTO USUARIO (nombre, correo, contrasena, rol, estado) VALUES (?, ?, ?, ?, ?)',
      [nombre, correo, clave, rol, 'activo']
    );
    return alta.insertId;
  }
  const id = filas[0].id_usuario;
  await base.query(
    'UPDATE USUARIO SET nombre = ?, correo = ?, contrasena = ?, rol = ?, estado = ? WHERE id_usuario = ?',
    [nombre, correo, clave, rol, 'activo', id]
  );
  return id;
}

// Crea o reactiva los tres perfiles y sus fichas de rol.
async function asegurarPerfilesLeonel() {
  const clave = String(process.env.ATLAS_LEONEL_CLAVE || '').trim();
  if (clave === '') return;

  await asegurarUsuario('leonel_admin', 'administrador', clave);
  const idEntrenadorUsuario = await asegurarUsuario('leonel_entrenador', 'entrenador', clave);
  const idPracticanteUsuario = await asegurarUsuario('leonel_practicante', 'practicante', clave);

  const [entrenadores] = await base.query(
    'SELECT id_entrenador FROM ENTRENADOR WHERE id_usuario = ?',
    [idEntrenadorUsuario]
  );
  let idEntrenador;
  if (entrenadores.length === 0) {
    const [alta] = await base.query('INSERT INTO ENTRENADOR (id_usuario) VALUES (?)', [idEntrenadorUsuario]);
    idEntrenador = alta.insertId;
  } else {
    idEntrenador = entrenadores[0].id_entrenador;
  }

  const [practicantes] = await base.query(
    'SELECT id_practicante FROM PRACTICANTE WHERE id_usuario = ?',
    [idPracticanteUsuario]
  );
  if (practicantes.length === 0) {
    await base.query(
      'INSERT INTO PRACTICANTE (id_usuario, id_entrenador, estado, cuota_al_dia) VALUES (?, ?, ?, 0)',
      [idPracticanteUsuario, idEntrenador, 'activo']
    );
  } else {
    await base.query(
      'UPDATE PRACTICANTE SET id_entrenador = ?, estado = ? WHERE id_usuario = ?',
      [idEntrenador, 'activo', idPracticanteUsuario]
    );
  }

  const [filasPracticante] = await base.query(
    'SELECT id_practicante FROM PRACTICANTE WHERE id_usuario = ?',
    [idPracticanteUsuario]
  );
  if (filasPracticante.length === 0) return;
  await asegurarRutinaLeonel(idEntrenador, filasPracticante[0].id_practicante);
}

// Busca un ejercicio común o, si no está, uno de este entrenador. Si falta, lo crea.
async function idEjercicioDeRutina(idEntrenador, nombre, detalle, propio) {
  if (!propio) {
    const [comunes] = await base.query(
      'SELECT id_ejercicio FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = ?',
      [nombre]
    );
    if (comunes.length > 0) return comunes[0].id_ejercicio;
  }
  const [propios] = await base.query(
    'SELECT id_ejercicio FROM EJERCICIO WHERE id_entrenador = ? AND nombre = ?',
    [idEntrenador, nombre]
  );
  if (propios.length > 0) return propios[0].id_ejercicio;
  const [alta] = await base.query(
    'INSERT INTO EJERCICIO (id_entrenador, nombre, detalle) VALUES (?, ?, ?)',
    [idEntrenador, nombre, detalle]
  );
  return alta.insertId;
}

// Deja en leonel_practicante la rutina con los cuatro ejercicios de la grilla.
async function asegurarRutinaLeonel(idEntrenador, idPracticante) {
  const ejercicios = [
    ['Press prueba 08152', 'Press de prueba de la rutina asignada.', true, 1, 3, 10],
    ['Sentadilla trasera', 'Barra sobre la espalda, bajada hasta que el muslo quede paralelo al piso.', false, 2, 4, 8],
    ['Press de banca', 'Barra en banco plano, desde el pecho hasta los brazos extendidos.', false, 3, 3, 10],
    ['Peso muerto convencional', 'Barra desde el piso, agarre al ancho de los hombros.', false, 4, 5, 5]
  ];

  const [rutinas] = await base.query(
    'SELECT id_rutina FROM RUTINA WHERE id_entrenador = ? AND nombre = ?',
    [idEntrenador, 'Rutina prueba 08169']
  );
  let idRutina;
  if (rutinas.length === 0) {
    const [alta] = await base.query(
      'INSERT INTO RUTINA (id_entrenador, nombre, alimentacion, descanso_cuidado) VALUES (?, ?, ?, ?)',
      [idEntrenador, 'Rutina prueba 08169', 'Comida del día, sin indicación médica.', 'Descanso entre series y cuidado de la técnica.']
    );
    idRutina = alta.insertId;
  } else {
    idRutina = rutinas[0].id_rutina;
  }

  for (const item of ejercicios) {
    const idEjercicio = await idEjercicioDeRutina(idEntrenador, item[0], item[1], item[2]);
    const [ya] = await base.query(
      'SELECT id_ejercicio FROM RUTINA_EJERCICIO WHERE id_rutina = ? AND id_ejercicio = ?',
      [idRutina, idEjercicio]
    );
    if (ya.length === 0) {
      await base.query(
        'INSERT INTO RUTINA_EJERCICIO (id_rutina, id_ejercicio, orden, series, repeticiones) VALUES (?, ?, ?, ?, ?)',
        [idRutina, idEjercicio, item[3], item[4], item[5]]
      );
    } else {
      await base.query(
        'UPDATE RUTINA_EJERCICIO SET orden = ?, series = ?, repeticiones = ? WHERE id_rutina = ? AND id_ejercicio = ?',
        [item[3], item[4], item[5], idRutina, idEjercicio]
      );
    }
  }

  const [asignada] = await base.query(
    'SELECT id_asignacion FROM ASIGNACION WHERE id_rutina = ? AND id_practicante = ?',
    [idRutina, idPracticante]
  );
  if (asignada.length === 0) {
    await base.query(
      'INSERT INTO ASIGNACION (id_rutina, id_practicante) VALUES (?, ?)',
      [idRutina, idPracticante]
    );
  }
}

module.exports = { asegurarPerfilesLeonel };
