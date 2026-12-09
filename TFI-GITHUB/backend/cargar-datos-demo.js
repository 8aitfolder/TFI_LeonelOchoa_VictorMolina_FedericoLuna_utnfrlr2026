// Carga de prueba: 12 entrenadores y 300 practicantes, con turnos y cobros del mes.
// No toca admin@atlas.local ni las cuentas leonel_*. Correo: carga...@atlas.local.
// La clave de estas cuentas es ATLAS_DEMO_PASSWORD o, si no está, la misma del administrador inicial en sql/crear_tablas.sql.
const mysql = require('mysql2/promise');

const PASS = process.env.ATLAS_DEMO_PASSWORD || 'atlas2026';
const META_ENTRENADORES = 12;
const META_PRACTICANTES = 300;
const CUOTA = 15000;

const nombres = [
  'Ana', 'Bruno', 'Carla', 'Diego', 'Elena', 'Facundo', 'Gina', 'Hugo', 'Iris', 'Julián',
  'Karen', 'Luis', 'Mara', 'Nicolás', 'Olga', 'Pablo', 'Quimey', 'Rosa', 'Santiago', 'Tania',
  'Ulises', 'Valentina', 'Walter', 'Ximena', 'Yago', 'Zoe', 'Agustín', 'Belén', 'Ciro', 'Delfina',
  'Emilia', 'Franco', 'Guillermina', 'Hernán', 'Inés', 'Joaquín', 'Kiara', 'Lautaro', 'Milagros', 'Nahuel'
];
const apellidos = [
  'Acosta', 'Benítez', 'Castro', 'Domínguez', 'Espinoza', 'Fernández', 'Giménez', 'Herrera', 'Ibáñez', 'Juárez',
  'Kaufman', 'López', 'Méndez', 'Núñez', 'Ortiz', 'Paz', 'Quiroga', 'Ríos', 'Sosa', 'Torres',
  'Urrutia', 'Vega', 'Wong', 'Yáñez', 'Zárate', 'Alonso', 'Bustos', 'Correa', 'Díaz', 'Etcheverry'
];

const dias = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];

function nombreDe(i) {
  return nombres[i % nombres.length] + ' ' + apellidos[Math.floor(i / nombres.length) % apellidos.length];
}

function correoDe(prefijo, i) {
  return prefijo + String(i).padStart(3, '0') + '@atlas.local';
}

(async () => {
  const conexion = await mysql.createConnection({
    host: process.env.MYSQL_HOST || 'localhost',
    user: process.env.MYSQL_USER || 'root',
    password: process.env.MYSQL_PASSWORD || '',
    database: process.env.ATLAS_DB_NAME || 'atlas'
  });

  try {
    await conexion.beginTransaction();

    const [[conteoEnt]] = await conexion.query('SELECT COUNT(*) AS n FROM ENTRENADOR');
    const [[conteoPrac]] = await conexion.query('SELECT COUNT(*) AS n FROM PRACTICANTE');
    let faltanEnt = Math.max(0, META_ENTRENADORES - Number(conteoEnt.n));
    let faltanPrac = Math.max(0, META_PRACTICANTES - Number(conteoPrac.n));

    const idsEntrenador = [];
    const [existentes] = await conexion.query('SELECT id_entrenador FROM ENTRENADOR ORDER BY id_entrenador');
    for (const fila of existentes) idsEntrenador.push(fila.id_entrenador);

    let baseEnt = 1;
    while (faltanEnt > 0) {
      const correo = correoDe('entrenador', baseEnt);
      const [ya] = await conexion.query('SELECT id_usuario FROM USUARIO WHERE correo = ?', [correo]);
      baseEnt += 1;
      if (ya.length > 0) continue;
      const nombre = 'Prof. ' + nombreDe(baseEnt + 40);
      const [alta] = await conexion.query(
        'INSERT INTO USUARIO (nombre, correo, contrasena, rol) VALUES (?, ?, ?, ?)',
        [nombre, correo, PASS, 'entrenador']
      );
      const [ent] = await conexion.query(
        'INSERT INTO ENTRENADOR (id_usuario) VALUES (?)',
        [alta.insertId]
      );
      idsEntrenador.push(ent.insertId);
      // Tres turnos de la mañana para que el inicio muestre clases.
      for (let h = 8; h <= 10; h += 1) {
        await conexion.query(
          'INSERT INTO TURNO (id_entrenador, dia, hora, cupo, tipo) VALUES (?, ?, ?, ?, ?)',
          [ent.insertId, dias[(ent.insertId + h) % dias.length], String(h).padStart(2, '0') + ':00:00', 8, 'con entrenador']
        );
      }
      faltanEnt -= 1;
    }

    if (idsEntrenador.length === 0) {
      throw new Error('No hay entrenadores para asignar practicantes.');
    }

    const [admins] = await conexion.query(
      "SELECT id_usuario FROM USUARIO WHERE rol = 'administrador' ORDER BY id_usuario LIMIT 1"
    );
    if (admins.length === 0) throw new Error('Falta un administrador para registrar los cobros.');
    const idAdmin = admins[0].id_usuario;

    let basePrac = 1;
    let creados = 0;
    while (faltanPrac > 0) {
      const correo = correoDe('practicante', basePrac);
      const [ya] = await conexion.query('SELECT id_usuario FROM USUARIO WHERE correo = ?', [correo]);
      const indice = basePrac;
      basePrac += 1;
      if (ya.length > 0) continue;

      const nombre = nombreDe(indice);
      const idEntrenador = idsEntrenador[(indice - 1) % idsEntrenador.length];
      const estado = indice % 17 === 0 ? 'inactivo' : 'activo';
      const [alta] = await conexion.query(
        'INSERT INTO USUARIO (nombre, correo, contrasena, rol) VALUES (?, ?, ?, ?)',
        [nombre, correo, PASS, 'practicante']
      );
      const [prac] = await conexion.query(
        'INSERT INTO PRACTICANTE (id_usuario, id_entrenador, estado, cuota_al_dia) VALUES (?, ?, ?, 0)',
        [alta.insertId, idEntrenador, estado]
      );

      // Última cuota (mes anterior) para armar el esperado.
      const metodos = ['efectivo', 'transferencia', 'debito', 'credito', 'mercado pago'];
      const metodo = metodos[indice % metodos.length];
      await conexion.query(
        'INSERT INTO MOVIMIENTO (id_usuario, id_practicante, fecha, concepto, monto, metodo_pago, tipo) VALUES (?, ?, DATE_SUB(DATE_FORMAT(CURDATE(), \'%Y-%m-01\'), INTERVAL 1 DAY), ?, ?, ?, ?)',
        [idAdmin, prac.insertId, 'Cuota', CUOTA, metodo, 'cobro']
      );

      // Parte ya pagó este mes; otra queda deudora.
      if (estado === 'activo' && indice % 5 !== 0) {
        await conexion.query(
          'INSERT INTO MOVIMIENTO (id_usuario, id_practicante, fecha, concepto, monto, metodo_pago, tipo) VALUES (?, ?, CURDATE(), ?, ?, ?, ?)',
          [idAdmin, prac.insertId, 'Cuota', CUOTA, metodo, 'cobro']
        );
        await conexion.query(
          'UPDATE PRACTICANTE SET cuota_al_dia = 1 WHERE id_practicante = ?',
          [prac.insertId]
        );
      }

      faltanPrac -= 1;
      creados += 1;
    }

    await conexion.commit();

    const [[entFinal]] = await conexion.query('SELECT COUNT(*) AS n FROM ENTRENADOR');
    const [[pracFinal]] = await conexion.query('SELECT COUNT(*) AS n FROM PRACTICANTE');
    const [[usuFinal]] = await conexion.query('SELECT COUNT(*) AS n FROM USUARIO');
    console.log(
      'Listo. Entrenadores ' + entFinal.n +
      '. Practicantes ' + pracFinal.n +
      '. Usuarios ' + usuFinal.n +
      '. Nuevos practicantes en esta corrida: ' + creados +
      '. Contraseña de carga: ' + PASS
    );
  } catch (error) {
    await conexion.rollback();
    console.error(error);
    process.exitCode = 1;
  } finally {
    await conexion.end();
  }
})();
