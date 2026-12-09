// Caracteriza las reglas diarias sin iniciar HTTP, crear un esquema ni conectar a MySQL.
const { test, mock } = require('node:test');
const assert = require('node:assert/strict');
const mysql = require('mysql2/promise');

// La configuración recibe solo este pool: ni siquiera un fallo del doble puede abrir la base atlas.
const pool = {
  query() { assert.fail('Consulta de pool no prevista'); },
  getConnection() { assert.fail('Conexión no prevista'); }
};

function cargarMantenimiento() {
  const fabrica = mock.method(mysql, 'createPool', () => pool);
  try {
    return require('../servicios/mantenimiento');
  } finally {
    fabrica.mock.restore();
  }
}

const { aplicarReglasDelDia, cerrarRutinasDelDia } = cargarMantenimiento();

test('el primer acceso temprano deja sin cerrar la rutina aunque se vuelva después del último turno', async (t) => {
  // Miércoles, hora local. Ya terminó el turno de las 07:00, pero no el de las 17:00.
  const horaLocal = (hora, minuto) => new Date(2026, 11, 9, hora, minuto).getTime();
  t.mock.timers.enable({ apis: ['Date'], now: horaLocal(8, 15) });
  let asignada = true;
  const registro = [];
  let revisionesDeTurnos = 0;
  let liberaciones = 0;
  const persona = 7;
  const detalle = { rutina: 'Fuerza', ejercicio: 'Sentadilla', orden: 1, series: 3, repeticiones: 8 };

  // Devuelve una asignación con dos horarios efectivos del mismo día.
  t.mock.method(pool, 'query', async (sql, valores) => {
    if (/SELECT DISTINCT id_practicante FROM ASIGNACION/i.test(sql)) {
      return [asignada ? [{ id_practicante: persona }] : []];
    }
    if (/FROM SOLICITUD s JOIN TURNO/i.test(sql)) {
      assert.deepEqual(valores, [persona, 'miercoles']);
      revisionesDeTurnos++;
      return [[{ hora: '17:00' }, { hora: '07:00' }]];
    }
    if (/UPDATE SOLICITUD/i.test(sql)) {
      liberaciones++;
      return [{ affectedRows: 0 }];
    }
    assert.fail(sql);
  });

  // La consulta histórica está vacía; un cierre efectivo copiaría el ejercicio y quitaría la asignación.
  t.mock.method(pool, 'getConnection', async () => ({
    async beginTransaction() {}, async commit() {}, release() {},
    async rollback() { assert.fail('No se esperaba revertir el cierre'); },
    async query(sql, valores) {
      if (/FROM CONSULTA c/i.test(sql)) return [[]];
      if (/DELETE FROM (?:CONSULTA|MENSAJE) WHERE fecha/i.test(sql)) return [{ affectedRows: 0 }];
      if (/SELECT 1 FROM REGISTRO/i.test(sql)) return [registro];
      if (/FROM ASIGNACION a JOIN RUTINA/i.test(sql)) return [[detalle]];
      if (/INSERT INTO REGISTRO/i.test(sql)) {
        registro.push(valores);
        return [{ affectedRows: 1 }];
      }
      if (/DELETE FROM ASIGNACION/i.test(sql)) {
        assert.deepEqual(valores, [persona]);
        asignada = false;
        return [{ affectedRows: 1 }];
      }
      assert.fail(sql);
    }
  }));

  await aplicarReglasDelDia();
  assert.equal(revisionesDeTurnos, 1);
  assert.equal(liberaciones, 1);
  assert.equal(asignada, true);
  assert.deepEqual(registro, []);

  t.mock.timers.setTime(horaLocal(18, 1));
  await aplicarReglasDelDia();
  assert.equal(revisionesDeTurnos, 1, 'el segundo acceso no vuelve a mirar la última hora');
  assert.equal(liberaciones, 1);
  assert.equal(asignada, true);
  assert.deepEqual(registro, []);

  // Control: con la misma hora y los mismos datos, el cierre directo sí anota la rutina.
  await cerrarRutinasDelDia();
  assert.equal(asignada, false);
  assert.deepEqual(registro, [[persona, 'Fuerza', 'Sentadilla', 1, 3, 8]]);
});

test('si falla el borrado de la consulta se revierte el chat y el mismo día se puede reintentar', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 10, 9).getTime() });
  const fecha = '2026-12-10 08:00:00';
  const consulta = { id_consulta: 8, pregunta: '¿Cuántas series?', respuesta: 'Tres.', fecha,
    id_practicante_usuario: 20, id_entrenador_usuario: 4 };
  let guardado = { consultas: [consulta], mensajes: [] };
  const transacciones = [];
  let fallar = true;

  // Cada conexión trabaja con una copia: solo commit la hace visible para el reintento.
  t.mock.method(pool, 'getConnection', async () => {
    let cambios;
    return {
      async beginTransaction() {
        transacciones.push('inicio');
        cambios = { consultas: [...guardado.consultas], mensajes: [...guardado.mensajes] };
      },
      async query(sql, valores) {
        if (/FROM CONSULTA c/i.test(sql)) return [cambios.consultas];
        if (/INSERT INTO MENSAJE/i.test(sql)) {
          cambios.mensajes.push(valores);
          return [{ affectedRows: 1 }];
        }
        if (/DELETE FROM CONSULTA WHERE id_consulta/i.test(sql)) {
          assert.deepEqual(valores, [consulta.id_consulta]);
          assert.equal(cambios.mensajes.length, 2, 'el fallo ocurre después de las dos copias');
          if (fallar) throw new Error('Fallo al borrar la consulta de origen');
          cambios.consultas = [];
          return [{ affectedRows: 1 }];
        }
        if (/DELETE FROM (?:CONSULTA|MENSAJE) WHERE fecha/i.test(sql)) return [{ affectedRows: 0 }];
        assert.fail(sql);
      },
      async commit() { transacciones.push('confirmación'); guardado = cambios; },
      async rollback() { transacciones.push('reversión'); cambios = undefined; },
      release() { transacciones.push('liberación'); }
    };
  });
  t.mock.method(pool, 'query', async (sql) => {
    if (/SELECT DISTINCT id_practicante FROM ASIGNACION/i.test(sql)) return [[]];
    if (/UPDATE SOLICITUD/i.test(sql)) return [{ affectedRows: 0 }];
    assert.fail(sql);
  });

  await assert.rejects(aplicarReglasDelDia(), /Fallo al borrar la consulta de origen/);
  assert.deepEqual(transacciones, ['inicio', 'reversión', 'liberación']);
  assert.deepEqual(guardado, { consultas: [consulta], mensajes: [] });

  fallar = false;
  await aplicarReglasDelDia();
  assert.deepEqual(transacciones.slice(3), ['inicio', 'confirmación', 'liberación']);
  assert.deepEqual(guardado, { consultas: [], mensajes: [
    [4, 20, 20, consulta.pregunta, fecha],
    [4, 20, 4, consulta.respuesta, fecha]
  ] });
});
