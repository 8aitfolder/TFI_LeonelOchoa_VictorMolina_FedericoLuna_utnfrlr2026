// Deja la base con cuentas de prueba: dos por rol, rutinas, pagos y un practicante libre.
// Borra conversaciones y el resto de las personas. No borra los ejercicios comunes.
require('./config/entorno');
const mysql = require('mysql2/promise');

const claveDemo = process.env.ATLAS_DEMO_PASSWORD || 'atlas2026';

function claveDe(nombre) {
  const valor = String(process.env[nombre] || '').trim();
  return valor === '' ? claveDemo : valor;
}

function correoDe(nombre, reserva) {
  const valor = String(process.env[nombre] || '').trim();
  return valor === '' ? reserva : valor;
}

const dias = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'];

function fechaISO(fecha) {
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return fecha.getFullYear() + '-' + mes + '-' + dia;
}

function lunesDeEstaSemana() {
  const hoy = new Date();
  const resta = hoy.getDay() === 0 ? 6 : hoy.getDay() - 1;
  return new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - resta);
}

async function crearUsuario(conexion, nombre, correo, clave, rol) {
  const [alta] = await conexion.query(
    'INSERT INTO USUARIO (nombre, correo, contrasena, rol, estado) VALUES (?, ?, ?, ?, ?)',
    [nombre, correo, clave, rol, 'activo']
  );
  return alta.insertId;
}

async function idEjercicio(conexion, nombre) {
  const [filas] = await conexion.query(
    'SELECT id_ejercicio FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = ?',
    [nombre]
  );
  if (filas.length === 0) throw new Error('Falta el ejercicio común ' + nombre);
  return filas[0].id_ejercicio;
}

async function crearRutina(conexion, idEntrenador, nombre, ejercicios) {
  const [alta] = await conexion.query(
    'INSERT INTO RUTINA (id_entrenador, nombre, alimentacion, descanso_cuidado) VALUES (?, ?, ?, ?)',
    [idEntrenador, nombre, 'Comida del día, sin indicación médica.', 'Descanso entre series y cuidado de la técnica.']
  );
  let orden = 1;
  for (const item of ejercicios) {
    await conexion.query(
      'INSERT INTO RUTINA_EJERCICIO (id_rutina, id_ejercicio, orden, series, repeticiones) VALUES (?, ?, ?, ?, ?)',
      [alta.insertId, item.id, orden, item.series, item.repeticiones]
    );
    orden += 1;
  }
  return alta.insertId;
}

async function publicarSemana(conexion, idEntrenador, hora, tipo, cupo) {
  const ids = [];
  for (const dia of dias) {
    const [alta] = await conexion.query(
      'INSERT INTO TURNO (id_entrenador, dia, hora, cupo, tipo) VALUES (?, ?, ?, ?, ?)',
      [idEntrenador, dia, hora, cupo, tipo]
    );
    ids.push({ id: alta.insertId, dia });
  }
  return ids;
}

(async () => {
  const conexion = await mysql.createConnection({
    host: process.env.MYSQL_HOST || 'localhost',
    user: process.env.MYSQL_USER || 'root',
    password: process.env.MYSQL_PASSWORD || '',
    database: process.env.ATLAS_DB_NAME || 'atlas'
  });

  try {
    await conexion.query('SET FOREIGN_KEY_CHECKS = 0');
    for (const tabla of [
      'CONVERSACION_VISTA', 'MENSAJE', 'CONSULTA', 'REGISTRO', 'RECUPERACION',
      'SOLICITUD', 'ASIGNACION', 'RUTINA_EJERCICIO', 'RUTINA', 'MOVIMIENTO',
      'TURNO', 'PRACTICANTE', 'ENTRENADOR', 'USUARIO'
    ]) {
      await conexion.query('TRUNCATE TABLE ' + tabla);
    }
    await conexion.query('DELETE FROM EJERCICIO WHERE id_entrenador IS NOT NULL');
    await conexion.query('SET FOREIGN_KEY_CHECKS = 1');
    await conexion.beginTransaction();

    const idAdmin = await crearUsuario(
      conexion,
      'Administrador',
      correoDe('ATLAS_ADMIN_CORREO', 'admin@atlas.local'),
      claveDe('ATLAS_ADMIN_CLAVE'),
      'administrador'
    );
    const idAdminSala = await crearUsuario(
      conexion,
      'Administracion sala',
      correoDe('ATLAS_ADMIN2_CORREO', 'admin.sala@atlas.local'),
      claveDe('ATLAS_ADMIN2_CLAVE'),
      'administrador'
    );

    const idUsuarioAna = await crearUsuario(
      conexion,
      'Ana Entrenadora',
      correoDe('ATLAS_ENTRENADOR_CORREO', 'ana.entrenadora@atlas.local'),
      claveDe('ATLAS_ENTRENADOR_CLAVE'),
      'entrenador'
    );
    const idUsuarioBruno = await crearUsuario(
      conexion,
      'Bruno Entrenador',
      correoDe('ATLAS_ENTRENADOR2_CORREO', 'bruno.entrenador@atlas.local'),
      claveDe('ATLAS_ENTRENADOR2_CLAVE'),
      'entrenador'
    );
    const [altaAna] = await conexion.query('INSERT INTO ENTRENADOR (id_usuario) VALUES (?)', [idUsuarioAna]);
    const [altaBruno] = await conexion.query('INSERT INTO ENTRENADOR (id_usuario) VALUES (?)', [idUsuarioBruno]);
    const idAna = altaAna.insertId;
    const idBruno = altaBruno.insertId;

    await conexion.query(
      'INSERT INTO EJERCICIO (id_entrenador, nombre, detalle) VALUES (?, ?, ?), (?, ?, ?)',
      [
        idAna, 'Remo de sala', 'Remo con apoyo, propio de esta entrenadora.',
        idBruno, 'Press de sala', 'Press de pie, propio de este entrenador.'
      ]
    );

    const sentadilla = await idEjercicio(conexion, 'Sentadilla trasera');
    const banca = await idEjercicio(conexion, 'Press de banca');
    const muerto = await idEjercicio(conexion, 'Peso muerto convencional');
    const militar = await idEjercicio(conexion, 'Press militar');
    const remo = await idEjercicio(conexion, 'Remo con barra');
    const dominadas = await idEjercicio(conexion, 'Dominadas');

    const rutinaAna = await crearRutina(conexion, idAna, 'Fuerza de sala', [
      { id: sentadilla, series: 4, repeticiones: 8 },
      { id: banca, series: 3, repeticiones: 10 },
      { id: muerto, series: 3, repeticiones: 6 },
      { id: militar, series: 3, repeticiones: 8 }
    ]);
    const rutinaBruno = await crearRutina(conexion, idBruno, 'Espalda y banca', [
      { id: remo, series: 4, repeticiones: 10 },
      { id: dominadas, series: 3, repeticiones: 8 },
      { id: banca, series: 3, repeticiones: 10 }
    ]);
    const rutinaLibre = await crearRutina(conexion, idAna, 'Libre de sala', [
      { id: sentadilla, series: 3, repeticiones: 12 },
      { id: remo, series: 3, repeticiones: 12 },
      { id: militar, series: 3, repeticiones: 10 }
    ]);

    const idUsuarioLucia = await crearUsuario(
      conexion,
      'Lucia Practicante',
      correoDe('ATLAS_PRACTICANTE_CORREO', 'lucia.practicante@atlas.local'),
      claveDe('ATLAS_PRACTICANTE_CLAVE'),
      'practicante'
    );
    const idUsuarioMateo = await crearUsuario(
      conexion,
      'Mateo Practicante',
      correoDe('ATLAS_PRACTICANTE2_CORREO', 'mateo.practicante@atlas.local'),
      claveDe('ATLAS_PRACTICANTE2_CLAVE'),
      'practicante'
    );
    const idUsuarioLibre = await crearUsuario(
      conexion,
      'Libre Practicante',
      correoDe('ATLAS_LIBRE_CORREO', 'libre.practicante@atlas.local'),
      claveDe('ATLAS_LIBRE_CLAVE'),
      'practicante'
    );
    const [altaLucia] = await conexion.query(
      'INSERT INTO PRACTICANTE (id_usuario, id_entrenador, estado, cuota_al_dia) VALUES (?, ?, ?, 1)',
      [idUsuarioLucia, idAna, 'activo']
    );
    const [altaMateo] = await conexion.query(
      'INSERT INTO PRACTICANTE (id_usuario, id_entrenador, estado, cuota_al_dia) VALUES (?, ?, ?, 1)',
      [idUsuarioMateo, idBruno, 'activo']
    );
    const [altaLibre] = await conexion.query(
      'INSERT INTO PRACTICANTE (id_usuario, id_entrenador, estado, cuota_al_dia) VALUES (?, ?, ?, 1)',
      [idUsuarioLibre, idAna, 'activo']
    );
    const idLucia = altaLucia.insertId;
    const idMateo = altaMateo.insertId;
    const idLibre = altaLibre.insertId;

    await conexion.query('INSERT INTO ASIGNACION (id_rutina, id_practicante) VALUES (?, ?), (?, ?), (?, ?)', [
      rutinaAna, idLucia,
      rutinaBruno, idMateo,
      rutinaLibre, idLibre
    ]);

    const turnosAna = await publicarSemana(conexion, idAna, '09:00:00', 'con entrenador', 6);
    const turnosBruno = await publicarSemana(conexion, idBruno, '18:00:00', 'con entrenador', 6);
    const turnosLibres = await publicarSemana(conexion, idAna, '11:00:00', 'libre', 8);
    await publicarSemana(conexion, idBruno, '19:00:00', 'libre', 8);
    const turnosTarde = await publicarSemana(conexion, idAna, '16:00:00', 'con entrenador', 6);

    for (const turno of turnosAna) {
      await conexion.query(
        'INSERT INTO SOLICITUD (id_practicante, id_turno, estado) VALUES (?, ?, ?)',
        [idLucia, turno.id, 'aceptada']
      );
    }
    for (let i = 0; i < turnosBruno.length; i += 1) {
      await conexion.query(
        'INSERT INTO SOLICITUD (id_practicante, id_turno, estado) VALUES (?, ?, ?)',
        [idMateo, turnosBruno[i].id, i === 1 ? 'baja_pedida' : 'aceptada']
      );
    }
    for (const turno of turnosLibres) {
      await conexion.query(
        'INSERT INTO SOLICITUD (id_practicante, id_turno, estado) VALUES (?, ?, ?)',
        [idLibre, turno.id, 'aceptada']
      );
    }

    const hoyNombre = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'][new Date().getDay()];
    const turnoHoy = turnosAna.find((turno) => turno.dia === hoyNombre);
    const turnoTarde = turnosTarde.find((turno) => turno.dia === hoyNombre);
    if (turnoHoy && turnoTarde) {
      await conexion.query(
        'INSERT INTO RECUPERACION (id_practicante, id_turno, id_turno_recuperacion, fecha, motivo) VALUES (?, ?, ?, CURDATE(), ?)',
        [idLucia, turnoHoy.id, turnoTarde.id, 'Cambio de hora del mismo día']
      );
    }

    const lunes = lunesDeEstaSemana();
    const anotados = [
      ['Libre de sala', 'Sentadilla trasera', 1, 3, 12],
      ['Libre de sala', 'Remo con barra', 2, 3, 12],
      ['Libre de sala', 'Press militar', 3, 3, 10]
    ];
    for (let i = 0; i < 7; i += 1) {
      const fecha = new Date(lunes.getFullYear(), lunes.getMonth(), lunes.getDate() + i);
      for (const fila of anotados) {
        await conexion.query(
          'INSERT INTO REGISTRO (id_practicante, fecha, rutina, ejercicio, orden, series, repeticiones) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [idLibre, fechaISO(fecha), fila[0], fila[1], fila[2], fila[3], fila[4]]
        );
      }
    }

    const cobros = [
      [idLucia, 'Cuota diciembre', 15000, 'efectivo'],
      [idMateo, 'Cuota diciembre', 15000, 'debito'],
      [idLibre, 'Cuota diciembre', 15000, 'billetera virtual']
    ];
    for (const cobro of cobros) {
      await conexion.query(
        'INSERT INTO MOVIMIENTO (id_usuario, id_practicante, fecha, concepto, monto, metodo_pago, tipo) VALUES (?, ?, CURDATE(), ?, ?, ?, ?)',
        [idAdmin, cobro[0], cobro[1], cobro[2], cobro[3], 'cobro']
      );
      await conexion.query(
        'INSERT INTO MOVIMIENTO (id_usuario, id_practicante, fecha, concepto, monto, metodo_pago, tipo) VALUES (?, ?, DATE_SUB(DATE_FORMAT(CURDATE(), \'%Y-%m-01\'), INTERVAL 1 DAY), ?, ?, ?, ?)',
        [idAdmin, cobro[0], 'Cuota mes anterior', cobro[2], 'credito', 'cobro']
      );
    }
    await conexion.query(
      'INSERT INTO MOVIMIENTO (id_usuario, id_practicante, fecha, concepto, monto, metodo_pago, tipo) VALUES (?, NULL, CURDATE(), ?, ?, ?, ?)',
      [idAdminSala, 'Reposicion de discos', 8200, 'efectivo', 'pago']
    );
    await conexion.query(
      'INSERT INTO MOVIMIENTO (id_usuario, id_practicante, fecha, concepto, monto, metodo_pago, tipo) VALUES (?, NULL, CURDATE(), ?, ?, ?, ?)',
      [idAdmin, 'Servicio de limpieza', 6400, 'debito', 'pago']
    );

    const mensajes = [
      [idAdminSala, idUsuarioAna, idAdminSala, 'La caja del mes ya está cargada.'],
      [idUsuarioAna, idUsuarioLucia, idUsuarioAna, 'La rutina de fuerza queda asignada esta semana.'],
      [idUsuarioAna, idUsuarioLucia, idUsuarioLucia, 'Recibido. Empiezo por la sentadilla.'],
      [idUsuarioBruno, idUsuarioMateo, idUsuarioBruno, 'El horario del martes sigue disponible.'],
      [idUsuarioBruno, idUsuarioMateo, idUsuarioMateo, 'Anotado. Voy a esa hora.'],
      [idAdmin, idUsuarioLibre, idUsuarioLibre, 'Consulta de prueba sobre el horario libre.']
    ];
    for (const mensaje of mensajes) {
      const a = Math.min(mensaje[0], mensaje[1]);
      const b = Math.max(mensaje[0], mensaje[1]);
      await conexion.query(
        'INSERT INTO MENSAJE (id_usuario_a, id_usuario_b, id_autor, texto) VALUES (?, ?, ?, ?)',
        [a, b, mensaje[2], mensaje[3]]
      );
    }

    await conexion.commit();
    const { asegurarPerfilesLeonel } = require('./config/perfiles');
    await asegurarPerfilesLeonel();
    const [[usuarios]] = await conexion.query('SELECT COUNT(*) AS n FROM USUARIO');
    const [[mensajesFinal]] = await conexion.query('SELECT COUNT(*) AS n FROM MENSAJE');
    console.log('Listo. Usuarios ' + usuarios.n + '. Mensajes de prueba ' + mensajesFinal.n + '.');
  } catch (error) {
    try { await conexion.rollback(); } catch (e) {}
    try { await conexion.query('SET FOREIGN_KEY_CHECKS = 1'); } catch (e) {}
    console.error(error);
    process.exitCode = 1;
  } finally {
    await conexion.end();
  }
})();
