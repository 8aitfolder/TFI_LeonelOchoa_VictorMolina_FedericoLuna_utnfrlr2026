// HTML de la rutina del entrenador y de la que ve el practicante.
const base = require('../config/base');
const fs = require('fs');
const paginas = require('../config/paginas');
const path = require('path');
const { entrenadorDeSesion } = require('../comun/entrenador');
const { texto } = require('../comun/html');
const { semanaEntrenada } = require('../vistas/registro');
const { iconoEjercicio } = require('../comun/iconos');

// Muestra la alimentación y el descanso de una rutina como consejo.
// Si los dos están vacíos, no agrega nada.
// Deja el nombre del dato junto a su valor.
function datoRutina(nombre, valor) {
  return '<td class="dato-linea"><span class="dato-nombre">' + nombre + '</span> <span class="dato-valor">' + valor + '</span></td>';
}

function consejosRutina(alimentacion, descanso) {
  const comida = String(alimentacion || '').trim();
  const pausa = String(descanso || '').trim();
  if (comida === '' && pausa === '') return '';
  let html = '';
  if (comida !== '') html += '<p>Alimentación: ' + texto(comida) + '</p>';
  if (pausa !== '') html += '<p>Descanso y cuidado: ' + texto(pausa) + '</p>';
  html += '<p>Son consejos. No son una indicación médica. Para asesorarte correctamente, consultá a un especialista médico.</p>';
  return html;
}

// Arma la rutina con los desplegables, el orden y el aviso.
async function paginaRutina(req, res, aviso) {
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  const [rutinas] = await base.query(
    'SELECT id_rutina, nombre FROM RUTINA WHERE id_entrenador = ? ORDER BY nombre',
    [idEntrenador]
  );
  // Lista los de este entrenador y los de la lista común, que no tienen entrenador.
  const [ejercicios] = await base.query(
    'SELECT id_ejercicio, nombre FROM EJERCICIO WHERE id_entrenador = ? OR id_entrenador IS NULL ORDER BY nombre',
    [idEntrenador]
  );
  const [orden] = await base.query(
    'SELECT re.id_rutina, re.id_ejercicio, re.orden, re.series, re.repeticiones, r.nombre AS rutina, e.nombre AS ejercicio ' +
    'FROM RUTINA_EJERCICIO re ' +
    'JOIN RUTINA r ON r.id_rutina = re.id_rutina ' +
    'JOIN EJERCICIO e ON e.id_ejercicio = re.id_ejercicio ' +
    'WHERE r.id_entrenador = ? ORDER BY r.nombre, re.orden',
    [idEntrenador]
  );
  let opcionesRutina = '';
  for (const fila of rutinas) {
    opcionesRutina += '<option value="' + fila.id_rutina + '">' + texto(fila.nombre) + '</option>';
  }
  let opcionesEjercicio = '';
  for (const fila of ejercicios) {
    opcionesEjercicio += '<option value="' + fila.id_ejercicio + '">' + texto(fila.nombre) + '</option>';
  }
  let contenidoRutinas = '';

  // Arma una tabla por rutina, con subir, bajar y sacar.
  for (const rutina of rutinas) {
    const ejerciciosRutina = orden.filter(
      fila => fila.id_rutina === rutina.id_rutina
    );

    let filas = '';

    for (const fila of ejerciciosRutina) {
      const oculto =
        '<input type="hidden" name="id_rutina" value="' + fila.id_rutina + '">' +
        '<input type="hidden" name="id_ejercicio" value="' + fila.id_ejercicio + '">';

      filas +=
        '<tr>' +
        '<td>' + fila.orden + '</td>' +
        '<td>' + texto(fila.ejercicio) + '</td>' +
        '<td>' + fila.series + '</td>' +
        '<td>' + fila.repeticiones + '</td>' +
        '<td>' +
        '<form method="post" action="/entrenador/rutina/ejercicio/subir">' +
          oculto + '<button type="submit">Subir</button></form>' +
        '<form method="post" action="/entrenador/rutina/ejercicio/bajar">' +
          oculto + '<button type="submit">Bajar</button></form>' +
        '<form method="post" action="/entrenador/rutina/ejercicio/sacar">' +
          oculto + '<button type="submit">Quitar</button></form>' +
        '</td></tr>';
    }

    if (ejerciciosRutina.length === 0) {
      filas = '<tr><td colspan="5">No hay ejercicios en esta rutina.</td></tr>';
    }

    contenidoRutinas +=
      '<section style="margin-top: 32px;">' +
        '<h2>' + texto(rutina.nombre) + '</h2>' +
        '<table>' +
          '<thead><tr>' +
            '<th>Orden</th>' +
            '<th>Ejercicio</th>' +
            '<th>Series</th>' +
            '<th>Repeticiones</th>' +
            '<th>Mover o quitar</th>' +
          '</tr></thead>' +
          '<tbody>' + filas + '</tbody>' +
        '</table>' +
      '</section>';
  }

  if (rutinas.length === 0) {
    contenidoRutinas = '<p>No hay rutinas creadas.</p>';
  }
  let pagina = fs.readFileSync(path.join(paginas, 'entrenador', 'rutina.html'), 'utf8');
  pagina = pagina.replace(
    '<option value="">Elegir rutina</option>',
    '<option value="">Elegir rutina</option>' + opcionesRutina
  );
  pagina = pagina.replace(
    '<option value="">Elegir ejercicio</option>',
    '<option value="">Elegir ejercicio</option>' + opcionesEjercicio
  );
  pagina = pagina.replace(
    '<div id="lista-rutinas"></div>',
    () => '<div id="lista-rutinas">' + contenidoRutinas + '</div>'
  );
  res.send(pagina.replace('<p id="aviso"></p>', '<p id="aviso">' + texto(aviso) + '</p>'));
}

// Muestra las rutinas asignadas al practicante de la sesión.
async function paginaRutinaPracticante(req, res) {
  let pagina = fs.readFileSync(
    path.join(paginas, 'practicante', 'rutina.html'),
    'utf8'
  );

  // Lee las rutinas asignadas a la persona que entró.
  const [rutinas] = await base.query(`
    SELECT
      r.id_rutina,
      r.nombre,
      r.alimentacion,
      r.descanso_cuidado
    FROM ASIGNACION a
    JOIN RUTINA r ON r.id_rutina = a.id_rutina
    JOIN PRACTICANTE p ON p.id_practicante = a.id_practicante
    WHERE p.id_usuario = ?
    ORDER BY r.nombre, r.id_rutina
  `, [req.session.id_usuario]);

  // Sin asignación, deja el aviso que ya está en la página.
  if (rutinas.length === 0) {
    res.send(pagina);
    return;
  }

  // Lee los ejercicios de esas rutinas, en el orden guardado.
  const [ejercicios] = await base.query(`
    SELECT
      re.id_rutina,
      re.id_ejercicio,
      re.orden,
      e.nombre AS ejercicio,
      re.series,
      re.repeticiones
    FROM ASIGNACION a
    JOIN PRACTICANTE p ON p.id_practicante = a.id_practicante
    JOIN RUTINA_EJERCICIO re ON re.id_rutina = a.id_rutina
    JOIN EJERCICIO e ON e.id_ejercicio = re.id_ejercicio
    WHERE p.id_usuario = ?
    ORDER BY re.id_rutina, re.orden, re.id_ejercicio
  `, [req.session.id_usuario]);

  // Arma una tabla por rutina. Debajo quedan la alimentación y el descanso.
  let contenido = '<div id="marcas-entreno" data-usuario="' + Number(req.session.id_usuario) + '">';

  for (const rutina of rutinas) {
    const ejerciciosRutina = ejercicios.filter(
      e => e.id_rutina === rutina.id_rutina
    );

    let filas = '';

    for (const ejercicio of ejerciciosRutina) {
      // Cada ejercicio de la rutina ocupa una fila: nombre, series y repeticiones.
      filas +=
        '<tr data-clave="' + ejercicio.id_rutina + '-' + ejercicio.id_ejercicio + '" data-series="' + ejercicio.series + '" data-repeticiones="' + ejercicio.repeticiones + '" data-ejercicio="' + texto(ejercicio.ejercicio) + '">' +
          datoRutina('Ejercicio', String(ejercicio.orden) + '. ' + iconoEjercicio(ejercicio.ejercicio) + texto(ejercicio.ejercicio)) +
          '<td class="dato-linea series-celda"><span class="dato-nombre">Series</span> <span class="dato-valor">' + ejercicio.series + '</span></td>' +
          '<td class="dato-linea reps-celda"><span class="dato-nombre">Repeticiones</span> <span class="dato-valor">' + ejercicio.repeticiones + '</span></td>' +
        '</tr>';
    }

    if (ejerciciosRutina.length === 0) {
      filas = '<tr><td colspan="3">No hay ejercicios en esta rutina.</td></tr>';
    }

    contenido +=
      '<section>' +
        '<h2>' + texto(rutina.nombre) + '</h2>' +
        '<table class="rutina-practica">' +
          '<thead>' +
            '<tr>' +
              '<th>Ejercicio</th>' +
              '<th>Series</th>' +
              '<th>Repeticiones</th>' +
            '</tr>' +
          '</thead>' +
          '<tbody>' + filas + '</tbody>' +
        '</table>' +
        consejosRutina(rutina.alimentacion, rutina.descanso_cuidado) +
      '</section>';
  }
  contenido += '</div>';

  // Saca el aviso vacío y deja las rutinas de esta sesión.
  pagina = pagina.replace(
    '<p id="sin-rutina">No hay una rutina asignada.</p>',
    () => contenido
  );
  pagina = pagina.replace(
    '<div id="rutinas-asignadas">',
    '<div id="rutinas-asignadas" data-usuario="' + Number(req.session.id_usuario) + '">'
  );
  const [practicante] = await base.query(
    'SELECT id_practicante FROM PRACTICANTE WHERE id_usuario = ?',
    [req.session.id_usuario]
  );
  const semana = practicante.length === 0 ? '' : await semanaEntrenada(practicante[0].id_practicante);
  pagina = pagina.replace('<div id="semana-entrenada"></div>', '<div id="semana-entrenada">' + semana + '</div>');

  res.send(pagina);
}

module.exports = { consejosRutina, datoRutina, paginaRutina, paginaRutinaPracticante };
