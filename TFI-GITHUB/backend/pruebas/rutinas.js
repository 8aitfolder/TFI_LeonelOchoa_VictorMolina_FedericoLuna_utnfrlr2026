// Contrasta el catálogo del entrenador, los ejercicios de la rutina y el retiro de asignaciones.
const assert = require('node:assert/strict');
const { persona, unica } = require('./datos');

async function ejercicios(ctx) {
  const { sql } = ctx;
  const e = await persona(ctx, 'Profe ejercicios');
  const otro = await persona(ctx, 'Profe otro catalogo');
  const ruta = '/entrenador/ejercicios';
  const nombre = 'Elevación <propia>';
  assert.match(await e.sesion.html(ruta, { nombre, detalle: '' }), /Faltan nombre o detalle/);
  assert.deepEqual(await sql('SELECT id_ejercicio FROM EJERCICIO WHERE id_entrenador=?', [e.id]), []);
  const pagina = await e.sesion.html(ruta, { nombre, detalle: 'Desde el banco & de pie' });
  assert.match(pagina, /Quedó guardado/);
  assert.match(pagina, /Elevación &lt;propia&gt;<\/td><td>Desde el banco &amp; de pie/);
  assert.equal((await unica(sql, 'SELECT detalle FROM EJERCICIO WHERE nombre=? AND id_entrenador=?', [nombre, e.id])).detalle,
    'Desde el banco & de pie');
  const comunes = await sql('SELECT id_ejercicio, nombre FROM EJERCICIO WHERE id_entrenador IS NULL');
  assert.equal(comunes.length, 62);
  assert.equal(new Set(comunes.map(x => x.nombre)).size, 62);
  for (const [entrenador, esPropio] of [[e, true], [otro, false]]) {
    const catalogo = await entrenador.sesion.html(ruta + '.html');
    const seleccion = await entrenador.sesion.html('/entrenador/rutina.html');
    for (const comun of comunes) {
      assert.ok(seleccion.includes(`<option value="${comun.id_ejercicio}">${comun.nombre}</option>`), comun.nombre);
      assert.ok(!catalogo.includes(`<td>${comun.nombre}</td>`), comun.nombre);
    }
    assert.equal(catalogo.includes('Elevación &lt;propia&gt;'), esPropio);
    assert.equal(seleccion.includes('Elevación &lt;propia&gt;'), esPropio);
  }
}

async function rutinas(ctx) {
  const { sql } = ctx;
  const e = await persona(ctx, 'Profe rutinas');
  const otro = await persona(ctx, 'Profe otras rutinas');
  const p = await persona(ctx, 'Alumno rutinas', e);
  const segundo = await persona(ctx, 'Segundo rutinas', e);
  const ajeno = await persona(ctx, 'Alumno otro profe', otro);
  const ruta = '/entrenador/rutina';
  const nombre = 'Fuerza inicial';
  const datos = { nombre, consejos: 'si', alimentacion: 'Consejo comida', descanso_cuidado: 'Consejo pausa' };
  await e.sesion.redirige(ruta, datos, ruta + '.html?aviso=creada');
  assert.match(await e.sesion.html(ruta, datos), /Ya existe una rutina con ese nombre/);
  const rutina = await unica(sql, 'SELECT id_rutina, alimentacion, descanso_cuidado FROM RUTINA WHERE id_entrenador=? AND nombre=?', [e.id, nombre]);
  assert.equal(rutina.alimentacion, datos.alimentacion);
  assert.equal(rutina.descanso_cuidado, datos.descanso_cuidado);
  const { id_rutina } = rutina;
  const propio = (await sql("INSERT INTO EJERCICIO (id_entrenador,nombre,detalle) VALUES (?, 'Paso propio', 'Banco')", [e.id])).insertId;
  const privado = (await sql("INSERT INTO EJERCICIO (id_entrenador,nombre,detalle) VALUES (?, 'Paso ajeno', 'Banco')", [otro.id])).insertId;
  const comun = (await unica(sql, "SELECT id_ejercicio FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre='Sentadilla trasera'")).id_ejercicio;
  const vinculo = (id_ejercicio, orden) => ({ id_rutina, id_ejercicio, orden, series: 3, repeticiones: 8 });
  const agregar = (id, orden) => e.sesion.redirige(ruta + '/ejercicio', vinculo(id, orden), ruta + '.html?aviso=agregado');
  const ordenados = async () => (await sql('SELECT id_ejercicio FROM RUTINA_EJERCICIO WHERE id_rutina=? ORDER BY orden', [id_rutina])).map(x => x.id_ejercicio);
  assert.match(await e.sesion.html(ruta + '/ejercicio', vinculo(privado, 1)), /no son de este entrenador/);
  assert.match(await otro.sesion.html(ruta + '/ejercicio', vinculo(comun, 1)), /no son de este entrenador/);
  await agregar(propio, 1);
  assert.match(await e.sesion.html(ruta + '/ejercicio', vinculo(comun, 1)), /Ese orden ya está usado/);
  await agregar(comun, 2);
  for (const [accion, esperado] of [['subir', [comun, propio]], ['bajar', [propio, comun]]]) {
    await e.sesion.redirige(ruta + '/ejercicio/' + accion, vinculo(comun, 2), ruta + '.html?aviso=movido');
    assert.deepEqual(await ordenados(), esperado);
  }
  await e.sesion.redirige(ruta + '/ejercicio/sacar', vinculo(propio, 1), ruta + '.html?aviso=eliminado');
  assert.deepEqual(await ordenados(), [comun]);
  assert.equal((await unica(sql, 'SELECT nombre FROM EJERCICIO WHERE id_ejercicio=?', [propio])).nombre, 'Paso propio');
  await agregar(propio, 1);
  const asignar = '/entrenador/asignacion';
  assert.match(await e.sesion.html(asignar, { id_rutina, id_practicante: ajeno.id }), /no son de este entrenador/);
  for (const alumno of [p, segundo]) {
    assert.match(await e.sesion.html(asignar, { id_rutina, id_practicante: alumno.id }), /Quedó asignada/);
  }
  assert.match(await e.sesion.html(asignar, { id_rutina, id_practicante: p.id }), /ya tiene esta rutina/);
  const asignados = () => sql('SELECT id_asignacion,id_practicante FROM ASIGNACION WHERE id_rutina=? ORDER BY id_practicante', [id_rutina]);
  const filas = await asignados();
  assert.deepEqual(filas.map(x => x.id_practicante), [p.id, segundo.id]);
  for (const pagina of ['/practicante/rutina.html', '/practicante/menu.html']) {
    const html = await p.sesion.html(pagina);
    assert.match(html, /Fuerza inicial/);
    assert.match(html, /Paso propio<\/td><td>3<\/td><td>8<\/td>[\s\S]+sentadilla-trasera\.png[^>]*>Sentadilla trasera/);
    assert.match(html, /Alimentación: Consejo comida/);
    assert.match(html, /Descanso y cuidado: Consejo pausa/);
    assert.doesNotMatch(await ajeno.sesion.html(pagina), /Fuerza inicial/);
  }
  const id_asignacion = filas[0].id_asignacion;
  await e.sesion.redirige(asignar + '/sacar', { id_asignacion }, asignar + '.html?sacar=' + id_asignacion);
  assert.match(await e.sesion.html(asignar + '.html?sacar=' + id_asignacion), /¿Quitás Fuerza inicial de Alumno rutinas/);
  assert.deepEqual(await asignados(), filas);
  await e.sesion.redirige(asignar + '/sacar', { id_asignacion, confirmar: 'si' }, asignar + '.html?aviso=sacada');
  assert.deepEqual(await asignados(), filas.slice(1));
  assert.deepEqual(await sql('SELECT id_registro FROM REGISTRO WHERE id_practicante=?', [p.id]), []);
  assert.match(await p.sesion.html('/practicante/rutina.html'), /No hay una rutina asignada/);
  assert.match(await segundo.sesion.html('/practicante/rutina.html'), /Fuerza inicial/);
}

module.exports = { ejercicios, rutinas };
