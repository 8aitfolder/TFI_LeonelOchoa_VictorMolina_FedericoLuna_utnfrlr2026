// Publica las páginas, lee los formularios y consulta MySQL.
// Al ingresar, la sesión guarda id_usuario, rol y nombre.
const express = require('express');
const session = require('express-session');
const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');

const app = express();
const paginas = path.join(__dirname, '..', 'frontend');
const puerto = 3000;

// Lee los campos que envía un formulario.
app.use(express.urlencoded({ extended: false }));

// Prepara la sesión. No guarda id, rol ni nombre hasta que alguien ingrese.
app.use(session({
  secret: 'atlas-sesion',
  resave: false,
  saveUninitialized: false
}));

// Abre la base atlas. En esta máquina MySQL entra como root sin contraseña.
const base = mysql.createPool({
  host: 'localhost',
  user: 'root',
  password: process.env.MYSQL_PASSWORD || '',
  database: 'atlas'
});

// Sin sesión, una pantalla de rol vuelve al ingreso.
// Con otro rol, vuelve al menú de quien entró.
app.use((req, res, next) => {
  let pedido = '';
  if (req.path.startsWith('/administrador/')) pedido = 'administrador';
  if (req.path.startsWith('/entrenador/')) pedido = 'entrenador';
  if (req.path.startsWith('/practicante/')) pedido = 'practicante';
  if (pedido === '') {
    next();
    return;
  }
  if (!req.session.rol) {
    res.redirect('/');
    return;
  }
  if (req.session.rol !== pedido) {
    res.redirect('/' + req.session.rol + '/menu.html');
    return;
  }
  next();
});

// En el encabezado, el rol queda con el nombre de quien entró.
app.use((req, res, next) => {
  const rol = req.session && req.session.rol;
  const nombre = req.session && req.session.nombre;
  if (!rol || !nombre) {
    next();
    return;
  }
  const etiqueta = rol.charAt(0).toUpperCase() + rol.slice(1);
  const marca = '<p>' + etiqueta + '</p>';
  const puesto = '<p>' + etiqueta + ': ' + texto(nombre) + '</p>';
  const enviar = res.send.bind(res);
  res.send = (cuerpo) => {
    if (typeof cuerpo === 'string') {
      cuerpo = cuerpo.replace(marca, puesto);
      if (cuerpo.includes('</body>') && !cuerpo.includes('/js/atlas-tablas.js')) {
        cuerpo = cuerpo.replace('</body>', '<script src="/js/atlas-tablas.js"></script></body>');
      }
    }
    return enviar(cuerpo);
  };
  const enviarArchivo = res.sendFile.bind(res);
  res.sendFile = (ruta, opciones, callback) => {
    if (!String(ruta).endsWith('.html')) return enviarArchivo(ruta, opciones, callback);
    fs.readFile(ruta, 'utf8', (error, html) => {
      if (error) {
        const aviso = typeof opciones === 'function' ? opciones : callback;
        if (typeof aviso === 'function') aviso(error);
        return;
      }
      res.send(html);
    });
  };
  next();
});

// Abre el alta de practicante con la lista de entrenadores.
// Va antes de los archivos fijos: si no, el desplegable sale vacío.
app.get('/administrador/alta-practicante.html', async (req, res) => {
  try {
    await paginaPracticante(res, '');
  } catch (error) {
    res.status(500).send('<p>No se pudo leer la base. ' + texto(error.message) + '</p>');
  }
});

// Abre el cobro con la lista de practicantes.
app.get('/administrador/cobro.html', async (req, res) => {
  try {
    await paginaCobro(res, '');
  } catch (error) {
    res.status(500).send('<p>No se pudo leer la base. ' + texto(error.message) + '</p>');
  }
});

// Abre las fichas con los datos de practicantes y entrenadores.
app.get('/administrador/fichas.html', async (req, res) => {
  try {
    const avisos = {
      baja: 'Quedó inactivo.',
      alta: 'Quedó activo.',
      sacado: 'Quedó sacado.',
      falta: 'Ese horario no está.'
    };
    const aviso = Object.hasOwn(avisos, req.query.aviso) ? avisos[req.query.aviso] : '';
    await paginaFichas(req, res, aviso);
  } catch (error) {
    res.status(500).send('<p>No se pudo leer la base. ' + texto(error.message) + '</p>');
  }
});

// Pasa la ficha a activa o inactiva. Al dar de baja, el horario fijo se suelta.
app.post('/administrador/fichas/estado', async (req, res) => {
  const idPracticante = Number(req.body.id_practicante);
  const estado = String(req.body.estado || '');
  if (!Number.isInteger(idPracticante) || idPracticante <= 0 || (estado !== 'activo' && estado !== 'inactivo')) {
    res.redirect(303, '/administrador/fichas.html');
    return;
  }
  try {
    const [resultado] = await base.query(
      'UPDATE PRACTICANTE SET estado = ? WHERE id_practicante = ?',
      [estado, idPracticante]
    );
    if (resultado.affectedRows === 0) {
      res.redirect(303, '/administrador/fichas.html');
      return;
    }
    await soltarHorariosFijos();
    res.redirect(303, '/administrador/fichas.html?aviso=' + (estado === 'inactivo' ? 'baja' : 'alta'));
  } catch (error) {
    res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
  }
});

// Saca un rango de un entrenador. Pide confirmación antes de sacarlo.
app.post('/administrador/fichas/turno', async (req, res) => {
  const idEntrenador = Number(req.body.id_entrenador);
  const rango = rangoPedido(req.body);
  if (req.body.confirmar !== 'si' || !Number.isInteger(idEntrenador) || idEntrenador <= 0 || !rango) {
    res.redirect(303, '/administrador/fichas.html');
    return;
  }
  try {
    const [entrenadores] = await base.query(
      'SELECT id_entrenador FROM ENTRENADOR WHERE id_entrenador = ?',
      [idEntrenador]
    );
    if (entrenadores.length === 0) {
      res.redirect(303, '/administrador/fichas.html');
      return;
    }
    const sacados = await sacarTurnos(idEntrenador, rango.dia, rango.horas);
    res.redirect(303, '/administrador/fichas.html?aviso=' + (sacados === 0 ? 'falta' : 'sacado'));
  } catch (error) {
    res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
  }
});

// Abre los ejercicios del entrenador de la sesión.
app.get('/entrenador/ejercicios.html', async (req, res) => {
  try {
    await paginaEjercicios(req, res, '');
  } catch (error) {
    res.status(500).send('<p>No se pudo leer la base. ' + texto(error.message) + '</p>');
  }
});

// Abre las rutinas del entrenador de la sesión.
app.get('/entrenador/rutina.html', async (req, res) => {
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
    res.status(500).send('<p>No se pudo leer la base. ' + texto(error.message) + '</p>');
  }
});

// Abre la asignación con las rutinas y los practicantes de la sesión.
app.get('/entrenador/asignacion.html', async (req, res) => {
  try {
    const avisos = { sacada: 'Quedó sacada.' };
    const aviso = Object.hasOwn(avisos, req.query.aviso) ? avisos[req.query.aviso] : '';
    await paginaAsignacion(req, res, aviso);
  } catch (error) {
    res.status(500).send('<p>No se pudo leer la base. ' + texto(error.message) + '</p>');
  }
});

// Abre la agenda con los turnos del entrenador de la sesión.
app.get('/entrenador/agenda.html', async (req, res) => {
  try {
    const avisos = {
      sacado: 'Quedó sacado.',
      falta: 'Ese horario no está.'
    };
    const aviso = Object.hasOwn(avisos, req.query.aviso) ? avisos[req.query.aviso] : '';
    await paginaAgenda(req, res, aviso);
  } catch (error) {
    res.status(500).send('<p>No se pudo leer la base. ' + texto(error.message) + '</p>');
  }
});

// Abre los pedidos de los turnos del entrenador de la sesión.
app.get('/entrenador/solicitudes.html', async (req, res) => {
  try {
    const avisos = {
      aceptada: 'Quedó aceptada.',
      rechazada: 'Quedó rechazada.',
      lleno: 'No hay lugar. El pedido no cambió.',
      ocupada: 'Esa hora ya la tiene.',
      ya: 'Ese pedido ya estaba en ese estado.',
      ajena: 'Ese pedido no es de este entrenador.',
      sin_cuota: 'Falta la cuota de este mes.',
      inactivo: 'La ficha está inactiva.'
    };
    const aviso = Object.hasOwn(avisos, req.query.aviso) ? avisos[req.query.aviso] : '';
    await paginaSolicitudes(req, res, aviso);
  } catch (error) {
    res.status(500).send('<p>No se pudo leer la base. ' + texto(error.message) + '</p>');
  }
});

// La consulta se escribe en el inicio. Esta dirección vuelve ahí.
app.get('/entrenador/consultas.html', (req, res) => {
  const aviso = ['guardada', 'falta', 'ajena'].includes(String(req.query.aviso || '')) ? req.query.aviso : '';
  res.redirect(303, '/entrenador/menu.html' + (aviso === '' ? '' : '?aviso=' + aviso));
});

// Abre los horarios y pedidos del practicante de la sesión.
app.get('/practicante/horarios.html', async (req, res) => {
  try {
    const avisos = {
      solicitado: 'La solicitud quedó pendiente.',
      duplicado: 'Ya tenés una solicitud pendiente o aceptada para este turno.',
      ocupado: 'Esa hora ya la tenés.',
      invalido: 'El turno seleccionado no es válido.',
      sin_cuota: 'Falta la cuota de este mes.',
      inactivo: 'La ficha está inactiva.',
      recuperado: 'Quedó para hoy a esa hora.',
      sin_lugar: 'Ese horario ya no tiene lugar.',
      sin_tarde: 'No hay un horario más tarde.',
      ocupada: 'Esa hora ya la tenés.',
      ya_hoy: 'Ese horario de hoy ya fue cambiado.'
    };

    const aviso = Object.hasOwn(avisos, req.query.aviso)
      ? avisos[req.query.aviso]
      : '';

    await paginaHorariosPracticante(req, res, aviso);
  } catch (error) {
    res.status(500).send('<p>No se pudo leer la base. ' + texto(error.message) + '</p>');
  }
});

// Abre las rutinas asignadas al practicante de la sesión.
app.get('/practicante/rutina.html', async (req, res) => {
  try {
    await paginaRutinaPracticante(req, res);
  } catch (error) {
    res.status(500).send('<p>No se pudo leer la base. ' + texto(error.message) + '</p>');
  }
});

// La pregunta se escribe en el inicio. Esta dirección vuelve ahí.
app.get('/practicante/consulta.html', (req, res) => {
  const aviso = ['enviada', 'invalida', 'sin_entrenador'].includes(String(req.query.aviso || '')) ? req.query.aviso : '';
  res.redirect(303, '/practicante/menu.html' + (aviso === '' ? '' : '?aviso=' + aviso));
});

// Abre el inicio del administrador con la cuota, el mes, las clases y su conversación con el entrenador.
app.get('/administrador/menu.html', async (req, res) => {
  try {
    const avisos = {
      enviado: 'El mensaje quedó guardado.',
      vacio: 'Falta el mensaje.',
      ajena: 'Ese entrenador no está.',
      borrada: 'El mensaje quedó borrado.'
    };
    const aviso = Object.hasOwn(avisos, req.query.aviso) ? avisos[req.query.aviso] : '';
    const pedido = Number(req.query.chat);
    const chat = Number.isInteger(pedido) && pedido > 0 ? pedido : 0;
    await paginaMenuAdministrador(req, res, aviso, chat);
  } catch (error) {
    res.status(500).send('<p>No se pudo leer la base. ' + texto(error.message) + '</p>');
  }
});

// Abre el inicio del entrenador con las clases de hoy, los pedidos y las consultas.
app.get('/entrenador/menu.html', async (req, res) => {
  try {
    const avisos = {
      guardada: 'Quedó guardada.',
      falta: 'Falta la respuesta.',
      ajena: 'Esa consulta no es de este entrenador.',
      borrada: 'La consulta quedó borrada.',
      enviado: 'El mensaje quedó guardado.',
      vacio: 'Falta el mensaje.',
      ajeno: 'Esa conversación no es de este entrenador.',
      quitado: 'El mensaje quedó borrado.'
    };
    const aviso = Object.hasOwn(avisos, req.query.aviso) ? avisos[req.query.aviso] : '';
    const pedido = Number(req.query.chat);
    const chat = Number.isInteger(pedido) && pedido > 0 ? pedido : 0;
    const pedidoAdmin = Number(req.query.con);
    const con = Number.isInteger(pedidoAdmin) && pedidoAdmin > 0 ? pedidoAdmin : 0;
    await paginaMenuEntrenador(req, res, aviso, chat, con);
  } catch (error) {
    res.status(500).send('<p>No se pudo leer la base. ' + texto(error.message) + '</p>');
  }
});

// Abre el inicio del practicante con la cuota, los turnos, la rutina y la pregunta.
app.get('/practicante/menu.html', async (req, res) => {
  try {
    const avisos = {
      enviada: 'La consulta quedó guardada.',
      invalida: 'La pregunta debe contener entre 1 y 255 caracteres.',
      sin_entrenador: 'No se encontró un entrenador asignado.',
      borrada: 'La consulta quedó borrada.',
      ajena: 'Esa consulta no es de este practicante.'
    };
    const aviso = Object.hasOwn(avisos, req.query.aviso) ? avisos[req.query.aviso] : '';
    await paginaMenuPracticante(req, res, aviso);
  } catch (error) {
    res.status(500).send('<p>No se pudo leer la base. ' + texto(error.message) + '</p>');
  }
});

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

// Cierra la sesión y vuelve al ingreso.
app.get('/salir', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/');
  });
});

// Deja el texto del formulario como texto, para que no se interprete como HTML.
function texto(valor) {
  return String(valor)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// Muestra la alimentación y el descanso de una rutina como consejo.
// Si los dos están vacíos, no agrega nada.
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

// Dibujo de cada ejercicio común. El que carga un entrenador no tiene imagen.
const iconosEjercicio = {
  'Sentadilla trasera': 'sentadilla-trasera.png',
  'Sentadilla frontal': 'sentadilla-frontal.png',
  'Sentadilla goblet': 'sentadilla-goblet.png',
  'Peso muerto convencional': 'peso-muerto-convencional.png',
  'Peso muerto sumo': 'peso-muerto-sumo.png',
  'Peso muerto rumano': 'peso-muerto-rumano.png',
  'Press de banca': 'press-de-banca.png',
  'Press de banca con agarre cerrado': 'press-de-banca-con-agarre-cerrado.png',
  'Press militar': 'press-militar.png',
  'Arranque': 'arranque.png',
  'Cargada': 'cargada.png',
  'Envión': 'envion.png',
  'Tirón de arranque': 'tiron-de-arranque.png',
  'Tirón de cargada': 'tiron-de-cargada.png',
  'Press inclinado con barra': 'press-inclinado-con-barra.png',
  'Press declinado con barra': 'press-declinado-con-barra.png',
  'Press plano con mancuernas': 'press-plano-con-mancuernas.png',
  'Press inclinado con mancuernas': 'press-inclinado-con-mancuernas.png',
  'Aperturas con mancuernas': 'aperturas-con-mancuernas.png',
  'Fondos en paralelas': 'fondos-en-paralelas.png',
  'Remo con barra': 'remo-con-barra.png',
  'Remo Pendlay': 'remo-pendlay.png',
  'Remo con mancuerna': 'remo-con-mancuerna.png',
  'Remo al mentón': 'remo-al-menton.png',
  'Dominadas': 'dominadas.png',
  'Dominadas supinas': 'dominadas-supinas.png',
  'Peso muerto desde soportes': 'peso-muerto-desde-soportes.png',
  'Encogimientos con barra': 'encogimientos-con-barra.png',
  'Press militar sentado': 'press-militar-sentado.png',
  'Press con mancuernas sentado': 'press-con-mancuernas-sentado.png',
  'Press Arnold': 'press-arnold.png',
  'Elevaciones laterales': 'elevaciones-laterales.png',
  'Elevaciones frontales': 'elevaciones-frontales.png',
  'Pájaros': 'pajaros.png',
  'Sentadilla búlgara': 'sentadilla-bulgara.png',
  'Zancadas con mancuernas': 'zancadas-con-mancuernas.png',
  'Zancadas caminando': 'zancadas-caminando.png',
  'Paso al cajón': 'paso-al-cajon.png',
  'Hip thrust': 'hip-thrust.png',
  'Puente de glúteo': 'puente-de-gluteo.png',
  'Buenos días': 'buenos-dias.png',
  'Sentadilla con salto': 'sentadilla-con-salto.png',
  'Gemelos de pie': 'gemelos-de-pie.png',
  'Gemelos sentado': 'gemelos-sentado.png',
  'Curl con barra': 'curl-con-barra.png',
  'Curl con barra Z': 'curl-con-barra-z.png',
  'Curl con mancuernas': 'curl-con-mancuernas.png',
  'Curl martillo': 'curl-martillo.png',
  'Curl concentrado': 'curl-concentrado.png',
  'Press francés': 'press-frances.png',
  'Extensión de tríceps sobre la cabeza': 'extension-de-triceps.png',
  'Patada de tríceps': 'patada-de-triceps.png',
  'Fondos en banco': 'fondos-en-banco.png',
  'Plancha': 'plancha.png',
  'Plancha lateral': 'plancha-lateral.png',
  'Abdominal corto': 'abdominal-corto.png',
  'Elevación de piernas': 'elevacion-de-piernas.png',
  'Giro ruso': 'giro-ruso.png',
  'Insecto muerto': 'insecto-muerto.png',
  'Escaladores': 'escaladores.png',
  'Paseo del granjero': 'paseo-del-granjero.png',
  'Acarreo de valija': 'acarreo-de-valija.png'
};

// Devuelve el dibujo del ejercicio común. Si el nombre no está en la lista, no agrega imagen.
function iconoEjercicio(nombre) {
  const archivo = iconosEjercicio[nombre];
  if (!archivo) return '';
  return '<img class="icono-ejercicio" src="/img/ejercicios/' + archivo + '" alt="">';
}

// Vuelve a mostrar una página y deja el texto en el aviso.
function paginaConAviso(res, archivo, aviso) {
  const pagina = fs.readFileSync(archivo, 'utf8');
  res.send(pagina.replace(
    '<p id="aviso"></p>',
    '<p id="aviso">' + texto(aviso) + '</p>'
  ));
}

// Arma el alta de practicante con los entrenadores y el aviso.
async function paginaPracticante(res, aviso) {
  const [entrenadores] = await base.query(
    'SELECT e.id_entrenador, u.nombre FROM ENTRENADOR e JOIN USUARIO u ON u.id_usuario = e.id_usuario ORDER BY u.nombre'
  );
  let opciones = '';
  for (const fila of entrenadores) {
    opciones += '<option value="' + fila.id_entrenador + '">' + texto(fila.nombre) + '</option>';
  }
  let pagina = fs.readFileSync(path.join(paginas, 'administrador', 'alta-practicante.html'), 'utf8');
  pagina = pagina.replace(
    '<option value="">Elegir entrenador</option>',
    '<option value="">Elegir entrenador</option>' + opciones
  );
  if (aviso === '' && entrenadores.length === 0) {
    aviso = 'No hay entrenadores para elegir.';
  }
  res.send(pagina.replace(
    '<p id="aviso"></p>',
    '<p id="aviso">' + texto(aviso) + '</p>'
  ));
}

// Dice si la fecha del formulario es un día real, con año, mes y día.
function fechaValida(valor) {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor);
  if (!partes) return false;
  const anio = Number(partes[1]);
  const mes = Number(partes[2]);
  const dia = Number(partes[3]);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  return fecha.getUTCFullYear() === anio && fecha.getUTCMonth() === mes - 1 && fecha.getUTCDate() === dia;
}

// Arma el cobro con los practicantes y el aviso.
async function paginaCobro(res, aviso) {
  const [practicantes] = await base.query(
    'SELECT p.id_practicante, u.nombre FROM PRACTICANTE p JOIN USUARIO u ON u.id_usuario = p.id_usuario ORDER BY u.nombre'
  );
  let opciones = '';
  for (const fila of practicantes) {
    opciones += '<option value="' + fila.id_practicante + '">' + texto(fila.nombre) + '</option>';
  }
  let pagina = fs.readFileSync(path.join(paginas, 'administrador', 'cobro.html'), 'utf8');
  pagina = pagina.replace(
    '<option value="">Elegir practicante</option>',
    '<option value="">Elegir practicante</option>' + opciones
  );
  if (aviso === '' && practicantes.length === 0) {
    aviso = 'No hay practicantes para elegir.';
  }
  res.send(pagina.replace(
    '<p id="aviso"></p>',
    '<p id="aviso">' + texto(aviso) + '</p>'
  ));
}

// Devuelve el primer día del mes y el primero del mes siguiente.
function periodoMes(valor) {
  const partes = /^(\d{4})-(\d{2})$/.exec(valor);
  if (!partes) return null;
  const anio = Number(partes[1]);
  const mes = Number(partes[2]);
  if (mes < 1 || mes > 12) return null;
  const siguienteMes = mes === 12 ? 1 : mes + 1;
  const siguienteAnio = mes === 12 ? anio + 1 : anio;
  return {
    valor: valor,
    inicio: valor + '-01',
    fin: String(siguienteAnio) + '-' + String(siguienteMes).padStart(2, '0') + '-01'
  };
}

// Arma las fichas de practicantes y entrenadores.
async function paginaFichas(req, res, aviso) {
  await soltarHorariosFijos();
  let pagina = fs.readFileSync(
    path.join(paginas, 'administrador', 'fichas.html'),
    'utf8'
  );

  const [practicantes] = await base.query(`
    SELECT
      p.id_practicante,
      u.nombre,
      p.estado,
      EXISTS (
        SELECT 1
        FROM MOVIMIENTO m
        WHERE m.id_practicante = p.id_practicante
          AND m.tipo = 'cobro'
          AND m.fecha >= DATE_FORMAT(CURDATE(), '%Y-%m-01')
          AND m.fecha < DATE_ADD(
            DATE_FORMAT(CURDATE(), '%Y-%m-01'),
            INTERVAL 1 MONTH
          )
      ) AS cuota_al_dia
    FROM PRACTICANTE p
    JOIN USUARIO u ON u.id_usuario = p.id_usuario
    ORDER BY u.nombre
  `);

  const [turnosAceptados] = await base.query(`
    SELECT
      s.id_practicante,
      t.dia,
      TIME_FORMAT(t.hora, '%H:%i') AS hora
    FROM SOLICITUD s
    JOIN TURNO t ON t.id_turno = s.id_turno
    WHERE s.estado = 'aceptada'
    ORDER BY t.dia, t.hora
  `);

  let filasPracticantes = '';

  for (const fila of practicantes) {
    const turnos = turnosAceptados
      .filter(t => t.id_practicante === fila.id_practicante)
      .map(t => texto(t.dia) + ' ' + texto(t.hora))
      .join('<br>');

    filasPracticantes +=
      '<tr>' +
        '<td>' + texto(fila.nombre) + '</td>' +
        '<td>' + texto(fila.estado) + '</td>' +
        '<td>' + (turnos || 'Sin turno aceptado') + '</td>' +
        '<td>' + (fila.cuota_al_dia ? 'Sí' : 'No') + '</td>' +
        '<td><form method="post" action="/administrador/fichas/estado">' +
        '<input type="hidden" name="id_practicante" value="' + fila.id_practicante + '">' +
        '<input type="hidden" name="estado" value="' + (fila.estado === 'activo' ? 'inactivo' : 'activo') + '">' +
        '<button type="submit">' + (fila.estado === 'activo' ? 'Dar de baja' : 'Activar') + '</button></form></td>' +
      '</tr>';
  }

  if (practicantes.length === 0) {
    filasPracticantes =
      '<tr><td colspan="5">No hay practicantes registrados.</td></tr>';
  }

  pagina = pagina.replace(
    '<tbody id="lista-practicantes"></tbody>',
    '<tbody id="lista-practicantes">' +
      filasPracticantes +
    '</tbody>'
  );

   const [entrenadores] = await base.query(`
    SELECT
      e.id_entrenador,
      u.nombre,
      (
        SELECT COUNT(*)
        FROM PRACTICANTE p
        WHERE p.id_entrenador = e.id_entrenador
      ) AS cantidad_practicantes
    FROM ENTRENADOR e
    JOIN USUARIO u ON u.id_usuario = e.id_usuario
    ORDER BY u.nombre
  `);

  const [horarios] = await base.query(`
    SELECT
      id_entrenador,
      dia,
      TIME_FORMAT(hora, '%H:%i') AS hora,
      tipo
    FROM TURNO
    ORDER BY dia, hora
  `);

  let filasEntrenadores = '';
  let opcionesEntrenador = '<option value="">Elegir entrenador</option>';
  const elegido = String(req.query.id_entrenador || '');

  for (const fila of entrenadores) {
    const turnos = horarios
      .filter(t => t.id_entrenador === fila.id_entrenador)
      .map(t => texto(t.dia) + ' ' + texto(t.hora) +
        ' (' + texto(t.tipo) + ')')
      .join('<br>');

    filasEntrenadores +=
      '<tr>' +
        '<td>' + texto(fila.nombre) + '</td>' +
        '<td>' + (turnos || 'Sin horarios') + '</td>' +
        '<td>' + fila.cantidad_practicantes + '</td>' +
      '</tr>';
    opcionesEntrenador +=
      '<option value="' + fila.id_entrenador + '"' +
      (elegido === String(fila.id_entrenador) ? ' selected' : '') + '>' +
      texto(fila.nombre) + '</option>';
  }

  if (entrenadores.length === 0) {
    filasEntrenadores =
      '<tr><td colspan="3">No hay entrenadores registrados.</td></tr>';
  }

  pagina = pagina.replace(
    '<tbody id="lista-entrenadores"></tbody>',
    '<tbody id="lista-entrenadores">' +
      filasEntrenadores +
    '</tbody>'
  );

  pagina = pagina.replace(
    '<select id="entrenador-sacar" name="id_entrenador" required></select>',
    '<select id="entrenador-sacar" name="id_entrenador" required>' + opcionesEntrenador + '</select>'
  );
  let confirmar = '';
  if (req.query.sacar === '1') {
    const rango = rangoPedido(req.query);
    const entrenador = entrenadores.find((fila) => String(fila.id_entrenador) === elegido);
    if (!rango || !entrenador) {
      aviso = aviso || 'Faltan entrenador, día o horario.';
    } else {
      confirmar =
        '<form method="post" action="/administrador/fichas/turno">' +
        '<input type="hidden" name="confirmar" value="si">' +
        '<input type="hidden" name="id_entrenador" value="' + entrenador.id_entrenador + '">' +
        '<input type="hidden" name="dia" value="' + texto(rango.dia) + '">' +
        '<input type="hidden" name="desde" value="' + texto(rango.desde) + '">' +
        '<input type="hidden" name="hasta" value="' + texto(rango.hasta) + '">' +
        '<p>¿Sacás el horario de ' + texto(entrenador.nombre) + ', ' + texto(fraseRango(rango)) + '?</p>' +
        '<button type="submit">Confirmar</button></form>' +
        '<form method="get" action="/administrador/fichas.html"><button type="submit">Volver</button></form>';
    }
  }
  pagina = pagina.replace('<div id="confirmar-sacar"></div>', '<div id="confirmar-sacar">' + confirmar + '</div>');

  res.send(pagina.replace(
    '<p id="aviso"></p>',
    '<p id="aviso">' + texto(aviso || '') + '</p>'
  ));
}

// Arma el mes con la suma de cobros, la de pagos y la resta.
async function paginaMes(res, pedido) {
  let pagina = fs.readFileSync(path.join(paginas, 'administrador', 'mes.html'), 'utf8');
  const periodo = periodoMes(pedido);
  if (!periodo) {
    res.send(pagina.replace(
      '<span id="resultado"></span>',
      '<span id="resultado">El mes no es válido.</span>'
    ));
    return;
  }
  const [filas] = await base.query(
    'SELECT COALESCE(SUM(CASE WHEN tipo = ? THEN monto ELSE 0 END), 0) AS cobros, ' +
    'COALESCE(SUM(CASE WHEN tipo = ? THEN monto ELSE 0 END), 0) AS pagos ' +
    'FROM MOVIMIENTO WHERE fecha >= ? AND fecha < ?',
    ['cobro', 'pago', periodo.inicio, periodo.fin]
  );
  const cobros = Number(filas[0].cobros);
  const pagos = Number(filas[0].pagos);
  const resta = Math.round(cobros * 100) - Math.round(pagos * 100);
  let resultado = (resta / 100).toFixed(2);
  if (resta > 0) resultado += '. El período cierra en positivo.';
  pagina = pagina.replace(
    '<input id="mes" name="mes" type="month" required>',
    '<input id="mes" name="mes" type="month" value="' + periodo.valor + '" required>'
  );
  pagina = pagina.replace('<span id="cobros"></span>', '<span id="cobros">' + (Math.round(cobros * 100) / 100).toFixed(2) + '</span>');
  pagina = pagina.replace('<span id="pagos"></span>', '<span id="pagos">' + (Math.round(pagos * 100) / 100).toFixed(2) + '</span>');
  pagina = pagina.replace('<span id="resultado"></span>', '<span id="resultado">' + texto(resultado) + '</span>');
  res.send(pagina);
}

// El mismo campo vale como nombre o como correo. La contraseña tiene que coincidir.
// Si hay más de una fila, no elige una: pide el correo.
// Si coincide una sola, abre el menú del rol. Si no, deja el aviso en el ingreso.
app.post('/ingreso', async (req, res) => {
  const usuario = String(req.body.usuario || '').trim();
  const contrasena = String(req.body.contrasena || '');
  const aviso = (textoAviso) => {
    const pagina = fs.readFileSync(path.join(paginas, 'ingreso.html'), 'utf8');
    res.send(pagina.replace('<p id="aviso"></p>', '<p id="aviso">' + textoAviso + '</p>'));
  };
  if (usuario === '' || contrasena === '') {
    aviso('Faltan el usuario o la contraseña.');
    return;
  }
  try {
    const [filas] = await base.query(
      'SELECT id_usuario, rol, nombre FROM USUARIO WHERE contrasena = ? AND (nombre = ? OR correo = ?)',
      [contrasena, usuario, usuario]
    );
    if (filas.length === 0) {
      aviso('Usuario o contraseña no coinciden.');
      return;
    }
    if (filas.length > 1) {
      aviso('Ese nombre corresponde a más de una persona. Entrá con el correo.');
      return;
    }
    req.session.id_usuario = filas[0].id_usuario;
    req.session.rol = filas[0].rol;
    req.session.nombre = filas[0].nombre;
    res.redirect('/' + filas[0].rol + '/menu.html');
  } catch (error) {
    res.status(500).send('<p>No se pudo leer la base. ' + error.message + '</p>');
  }
});

// Crea otro administrador con nombre, correo y contraseña.
// Si el correo ya existe, el aviso queda en la misma página.
app.post('/administrador/alta-administrador', async (req, res) => {
  const nombre = String(req.body.nombre || '').trim();
  const correo = String(req.body.correo || '').trim();
  const contrasena = String(req.body.contrasena || '');
  const archivo = path.join(paginas, 'administrador', 'alta-administrador.html');
  if (nombre === '' || correo === '' || contrasena === '') {
    paginaConAviso(res, archivo, 'Faltan nombre, correo o contraseña.');
    return;
  }
  try {
    await base.query(
      'INSERT INTO USUARIO (nombre, correo, contrasena, rol) VALUES (?, ?, ?, ?)',
      [nombre, correo, contrasena, 'administrador']
    );
    paginaConAviso(res, archivo, 'Quedó guardado.');
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      paginaConAviso(res, archivo, 'Ese correo ya está usado.');
      return;
    }
    res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
  }
});

// Crea el usuario entrenador y su fila en ENTRENADOR.
// Las dos filas se escriben juntas: si una falla, no queda la otra.
app.post('/administrador/alta-entrenador', async (req, res) => {
  const nombre = String(req.body.nombre || '').trim();
  const correo = String(req.body.correo || '').trim();
  const contrasena = String(req.body.contrasena || '');
  const archivo = path.join(paginas, 'administrador', 'alta-entrenador.html');
  if (nombre === '' || correo === '' || contrasena === '') {
    paginaConAviso(res, archivo, 'Faltan nombre, correo o contraseña.');
    return;
  }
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
    paginaConAviso(res, archivo, 'Quedó guardado.');
  } catch (error) {
    await conexion.rollback();
    if (error.code === 'ER_DUP_ENTRY') {
      paginaConAviso(res, archivo, 'Ese correo ya está usado.');
      return;
    }
    res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
  } finally {
    conexion.release();
  }
});

// Crea el usuario practicante y su fila en PRACTICANTE.
// Las dos filas se escriben juntas: si una falla, no queda la otra.
app.post('/administrador/alta-practicante', async (req, res) => {
  const nombre = String(req.body.nombre || '').trim();
  const correo = String(req.body.correo || '').trim();
  const contrasena = String(req.body.contrasena || '');
  const estado = String(req.body.estado || '');
  const idEntrenador = Number(req.body.id_entrenador);
  if (nombre === '' || correo === '' || contrasena === '') {
    await paginaPracticante(res, 'Faltan nombre, correo o contraseña.');
    return;
  }
  if (estado !== 'activo' && estado !== 'inactivo') {
    await paginaPracticante(res, 'El estado tiene que ser activo o inactivo.');
    return;
  }
  if (!Number.isInteger(idEntrenador) || idEntrenador <= 0) {
    await paginaPracticante(res, 'Elegí un entrenador.');
    return;
  }
  const conexion = await base.getConnection();
  try {
    const [existe] = await conexion.query(
      'SELECT id_entrenador FROM ENTRENADOR WHERE id_entrenador = ?',
      [idEntrenador]
    );
    if (existe.length === 0) {
      await paginaPracticante(res, 'Ese entrenador no está.');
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
    await paginaPracticante(res, 'Quedó guardado.');
  } catch (error) {
    await conexion.rollback();
    if (error.code === 'ER_DUP_ENTRY') {
      await paginaPracticante(res, 'Ese correo ya está usado.');
      return;
    }
    res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
  } finally {
    conexion.release();
  }
});

// Guarda un cobro del practicante y actualiza si la cuota está al día.
// La fila y la cuota se escriben juntas: si una falla, no queda la otra.
app.post('/administrador/cobro', async (req, res) => {
  const idPracticante = Number(req.body.id_practicante);
  const fecha = String(req.body.fecha || '');
  const concepto = String(req.body.concepto || '').trim();
  const monto = Number(req.body.monto);
  if (!Number.isInteger(idPracticante) || idPracticante <= 0) {
    await paginaCobro(res, 'Elegí un practicante.');
    return;
  }
  if (!fechaValida(fecha)) {
    await paginaCobro(res, 'La fecha no es válida.');
    return;
  }
  if (concepto === '' || concepto.length > 160) {
    await paginaCobro(res, 'El concepto es obligatorio y llega hasta 160 caracteres.');
    return;
  }
  if (!Number.isFinite(monto) || monto < 0 || monto > 99999999.99) {
    await paginaCobro(res, 'El monto tiene que ser un número de 0 o más.');
    return;
  }
  const conexion = await base.getConnection();
  try {
    const [existe] = await conexion.query(
      'SELECT id_practicante FROM PRACTICANTE WHERE id_practicante = ?',
      [idPracticante]
    );
    if (existe.length === 0) {
      await paginaCobro(res, 'Ese practicante no está.');
      return;
    }
    await conexion.beginTransaction();
    await conexion.query(
      'INSERT INTO MOVIMIENTO (id_usuario, id_practicante, fecha, concepto, monto, tipo) VALUES (?, ?, ?, ?, ?, ?)',
      [req.session.id_usuario, idPracticante, fecha, concepto, monto, 'cobro']
    );
    await conexion.query(
      'UPDATE PRACTICANTE SET cuota_al_dia = (' +
      'SELECT IF(COUNT(*) > 0, 1, 0) FROM MOVIMIENTO ' +
      'WHERE id_practicante = ? AND tipo = ? ' +
      "AND fecha >= DATE_FORMAT(CURDATE(), '%Y-%m-01') " +
      "AND fecha < DATE_ADD(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 1 MONTH)" +
      ') WHERE id_practicante = ?',
      [idPracticante, 'cobro', idPracticante]
    );
    await conexion.commit();
    await paginaCobro(res, 'Quedó guardado.');
  } catch (error) {
    await conexion.rollback();
    res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
  } finally {
    conexion.release();
  }
});

// Guarda un pago sin practicante. El detalle queda en el concepto.
// No cambia la cuota.
app.post('/administrador/pago', async (req, res) => {
  const fecha = String(req.body.fecha || '');
  const concepto = String(req.body.concepto || '').trim();
  const monto = Number(req.body.monto);
  const archivo = path.join(paginas, 'administrador', 'pago.html');
  if (!fechaValida(fecha)) {
    paginaConAviso(res, archivo, 'La fecha no es válida.');
    return;
  }
  if (concepto === '' || concepto.length > 160) {
    paginaConAviso(res, archivo, 'El concepto es obligatorio y llega hasta 160 caracteres.');
    return;
  }
  if (!Number.isFinite(monto) || monto < 0 || monto > 99999999.99) {
    paginaConAviso(res, archivo, 'El monto tiene que ser un número de 0 o más.');
    return;
  }
  try {
    await base.query(
      'INSERT INTO MOVIMIENTO (id_usuario, id_practicante, fecha, concepto, monto, tipo) VALUES (?, ?, ?, ?, ?, ?)',
      [req.session.id_usuario, null, fecha, concepto, monto, 'pago']
    );
    paginaConAviso(res, archivo, 'Quedó guardado.');
  } catch (error) {
    res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
  }
});

// Muestra cobros, pagos y la resta del mes elegido.
app.get('/administrador/mes', async (req, res) => {
  try {
    if (!req.query.mes) {
      res.sendFile(path.join(paginas, 'administrador', 'mes.html'));
      return;
    }
    await paginaMes(res, String(req.query.mes));
  } catch (error) {
    res.status(500).send('<p>No se pudo leer la base. ' + texto(error.message) + '</p>');
  }
});

// Devuelve el entrenador de la sesión. Si no hay fila, devuelve null.
async function entrenadorDeSesion(idUsuario) {
  const [filas] = await base.query(
    'SELECT id_entrenador FROM ENTRENADOR WHERE id_usuario = ?',
    [idUsuario]
  );
  if (filas.length === 0) return null;
  return filas[0].id_entrenador;
}

// Arma la página de ejercicios con la lista de este entrenador y el aviso.
async function paginaEjercicios(req, res, aviso) {
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  const [ejercicios] = await base.query(
    'SELECT nombre, detalle FROM EJERCICIO WHERE id_entrenador = ? ORDER BY nombre',
    [idEntrenador]
  );
  let filas = '';
  for (const fila of ejercicios) {
    filas += '<tr><td>' + texto(fila.nombre) + '</td><td>' + texto(fila.detalle) + '</td></tr>';
  }
  if (ejercicios.length === 0) {
    filas = '<tr><td colspan="2">No hay ejercicios de este entrenador.</td></tr>';
  }
  let pagina = fs.readFileSync(path.join(paginas, 'entrenador', 'ejercicios.html'), 'utf8');
  pagina = pagina.replace(
    '<tbody id="lista-ejercicios"></tbody>',
    '<tbody id="lista-ejercicios">' + filas + '</tbody>'
  );
  res.send(pagina.replace('<p id="aviso"></p>', '<p id="aviso">' + texto(aviso) + '</p>'));
}

// Guarda nombre y detalle en EJERCICIO, del entrenador de la sesión.
app.post('/entrenador/ejercicios', async (req, res) => {
  const nombre = String(req.body.nombre || '').trim();
  const detalle = String(req.body.detalle || '').trim();
  if (nombre === '' || nombre.length > 80 || detalle === '' || detalle.length > 255) {
    await paginaEjercicios(req, res, 'Faltan nombre o detalle.');
    return;
  }
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  if (idEntrenador === null) {
    await paginaEjercicios(req, res, 'Esta sesión no tiene entrenador.');
    return;
  }
  try {
    await base.query(
      'INSERT INTO EJERCICIO (id_entrenador, nombre, detalle) VALUES (?, ?, ?)',
      [idEntrenador, nombre, detalle]
    );
    await paginaEjercicios(req, res, 'Quedó guardado.');
  } catch (error) {
    res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
  }
});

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
        oculto + '<button type="submit">Sacar</button></form>' +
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
          '<th>Mover o sacar</th>' +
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

// Crea la rutina sin practicante. Los consejos se guardan solo si el tick vino marcado.
app.post('/entrenador/rutina', async (req, res) => {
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
    res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
  }
});

// Agrega un ejercicio de este entrenador a una rutina suya.
app.post('/entrenador/rutina/ejercicio', async (req, res) => {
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
    res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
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
    res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
  } finally {
    conexion.release();
  }
}

app.post('/entrenador/rutina/ejercicio/subir', async (req, res) => {
  await moverEjercicio(req, res, 'subir');
});

app.post('/entrenador/rutina/ejercicio/bajar', async (req, res) => {
  await moverEjercicio(req, res, 'bajar');
});

// Saca el ejercicio de la rutina. No borra el ejercicio ni la rutina.
app.post('/entrenador/rutina/ejercicio/sacar', async (req, res) => {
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
    res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
  }
});

// Arma la asignación con los desplegables, la lista y el aviso.
async function paginaAsignacion(req, res, aviso) {
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  const [rutinas] = await base.query(
    'SELECT id_rutina, nombre FROM RUTINA WHERE id_entrenador = ? ORDER BY nombre',
    [idEntrenador]
  );
  const [practicantes] = await base.query(
    'SELECT p.id_practicante, u.nombre FROM PRACTICANTE p ' +
    'JOIN USUARIO u ON u.id_usuario = p.id_usuario ' +
    'WHERE p.id_entrenador = ? ORDER BY u.nombre',
    [idEntrenador]
  );
  const [asignaciones] = await base.query(
    'SELECT a.id_asignacion, u.nombre AS practicante, r.nombre AS rutina FROM ASIGNACION a ' +
    'JOIN RUTINA r ON r.id_rutina = a.id_rutina ' +
    'JOIN PRACTICANTE p ON p.id_practicante = a.id_practicante ' +
    'JOIN USUARIO u ON u.id_usuario = p.id_usuario ' +
    'WHERE r.id_entrenador = ? ORDER BY r.nombre, u.nombre',
    [idEntrenador]
  );
  let opcionesRutina = '';
  for (const fila of rutinas) {
    opcionesRutina += '<option value="' + fila.id_rutina + '">' + texto(fila.nombre) + '</option>';
  }
  let opcionesPracticante = '';
  for (const fila of practicantes) {
    opcionesPracticante += '<option value="' + fila.id_practicante + '">' + texto(fila.nombre) + '</option>';
  }
  let filas = '';
  const confirmar = Number(req.query.sacar);
  for (const fila of asignaciones) {
    let accion = '';
    if (confirmar === fila.id_asignacion) {
      accion =
        '<form method="post" action="/entrenador/asignacion/sacar">' +
        '<input type="hidden" name="confirmar" value="si">' +
        '<input type="hidden" name="id_asignacion" value="' + fila.id_asignacion + '">' +
        '<p>¿Sacás ' + texto(fila.rutina) + ' de ' + texto(fila.practicante) + '?</p>' +
        '<button type="submit">Confirmar</button></form>' +
        '<form method="get" action="/entrenador/asignacion.html"><button type="submit">Volver</button></form>';
    } else {
      accion =
        '<form method="get" action="/entrenador/asignacion.html">' +
        '<input type="hidden" name="sacar" value="' + fila.id_asignacion + '">' +
        '<button type="submit">Sacar</button></form>';
    }
    filas +=
      '<tr><td>' + texto(fila.practicante) + '</td>' +
      '<td>' + texto(fila.rutina) + '</td>' +
      '<td>' + accion + '</td></tr>';
  }
  if (asignaciones.length === 0) {
    filas = '<tr><td colspan="3">No hay practicantes en las rutinas.</td></tr>';
  }
  let pagina = fs.readFileSync(path.join(paginas, 'entrenador', 'asignacion.html'), 'utf8');
  pagina = pagina.replace(
    '<option value="">Elegir rutina</option>',
    '<option value="">Elegir rutina</option>' + opcionesRutina
  );
  pagina = pagina.replace(
    '<option value="">Elegir practicante</option>',
    '<option value="">Elegir practicante</option>' + opcionesPracticante
  );
  pagina = pagina.replace(
    '<tbody id="lista-asignacion"></tbody>',
    '<tbody id="lista-asignacion">' + filas + '</tbody>'
  );
  res.send(pagina.replace('<p id="aviso"></p>', '<p id="aviso">' + texto(aviso) + '</p>'));
}

// Asigna una rutina de este entrenador a un practicante a su cargo. No copia la rutina.
app.post('/entrenador/asignacion', async (req, res) => {
  const idRutina = Number(req.body.id_rutina);
  const idPracticante = Number(req.body.id_practicante);
  if (!Number.isInteger(idRutina) || idRutina <= 0 || !Number.isInteger(idPracticante) || idPracticante <= 0) {
    await paginaAsignacion(req, res, 'Elegí una rutina y un practicante.');
    return;
  }
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  if (idEntrenador === null) {
    await paginaAsignacion(req, res, 'Esta sesión no tiene entrenador.');
    return;
  }
  try {
    const [rutina] = await base.query(
      'SELECT id_rutina FROM RUTINA WHERE id_rutina = ? AND id_entrenador = ?',
      [idRutina, idEntrenador]
    );
    const [practicante] = await base.query(
      'SELECT id_practicante FROM PRACTICANTE WHERE id_practicante = ? AND id_entrenador = ?',
      [idPracticante, idEntrenador]
    );
    if (rutina.length === 0 || practicante.length === 0) {
      await paginaAsignacion(req, res, 'La rutina o el practicante no son de este entrenador.');
      return;
    }
    await base.query(
      'INSERT INTO ASIGNACION (id_rutina, id_practicante) VALUES (?, ?)',
      [idRutina, idPracticante]
    );
    await paginaAsignacion(req, res, 'Quedó asignada.');
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      await paginaAsignacion(req, res, 'Ese practicante ya tiene esta rutina.');
      return;
    }
    res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
  }
});

// Saca la rutina de un practicante. No anota el entrenamiento: eso queda al terminar la hora.
app.post('/entrenador/asignacion/sacar', async (req, res) => {
  const idAsignacion = Number(req.body.id_asignacion);
  if (req.body.confirmar !== 'si' || !Number.isInteger(idAsignacion) || idAsignacion <= 0) {
    const consulta = Number.isInteger(idAsignacion) && idAsignacion > 0 ? '?sacar=' + idAsignacion : '';
    res.redirect(303, '/entrenador/asignacion.html' + consulta);
    return;
  }
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  if (idEntrenador === null) {
    await paginaAsignacion(req, res, 'Esta sesión no tiene entrenador.');
    return;
  }
  try {
    const [resultado] = await base.query(
      'DELETE a FROM ASIGNACION a JOIN RUTINA r ON r.id_rutina = a.id_rutina ' +
      'WHERE a.id_asignacion = ? AND r.id_entrenador = ?',
      [idAsignacion, idEntrenador]
    );
    res.redirect(303, '/entrenador/asignacion.html?aviso=' + (resultado.affectedRows === 0 ? '' : 'sacada'));
  } catch (error) {
    res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
  }
});

const dias = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'];

// Pasa una hora HH:MM a minutos. Si no tiene esa forma, devuelve null.
function minutosHora(hora) {
  const partes = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hora);
  if (!partes) return null;
  return Number(partes[1]) * 60 + Number(partes[2]);
}

// Arma una hora en punto por cada hora del rango. Hasta no se incluye.
function horasDelRango(desde, hasta) {
  const inicio = minutosHora(desde);
  const fin = minutosHora(hasta);
  if (inicio === null || fin === null || fin <= inicio) return [];
  const horas = [];
  for (let minuto = inicio; minuto < fin && horas.length < 18; minuto += 60) {
    const hora = Math.floor(minuto / 60);
    const resto = minuto % 60;
    horas.push(String(hora).padStart(2, '0') + ':' + String(resto).padStart(2, '0'));
  }
  return horas;
}

// Devuelve la hora siguiente, en punto. Si pasa de las 23, devuelve vacío.
function horaSiguiente(hora) {
  const minuto = minutosHora(hora);
  if (minuto === null || minuto + 60 >= 24 * 60) return '';
  const total = minuto + 60;
  return String(Math.floor(total / 60)).padStart(2, '0') + ':' + String(total % 60).padStart(2, '0');
}

// Lee día, desde y hasta. Hasta no entra. Si no sirve, devuelve null.
function rangoPedido(origen) {
  const dia = String(origen.dia || '');
  const desde = String(origen.desde || '');
  const hasta = String(origen.hasta || '');
  const horas = horasDelRango(desde, hasta);
  const inicio = minutosHora(desde);
  const fin = minutosHora(hasta);
  if ((dia !== 'todos' && !dias.includes(dia)) || horas.length === 0 || !desde.endsWith(':00') || !hasta.endsWith(':00')) return null;
  if (fin - inicio > 18 * 60) return null;
  return { dia, desde, hasta, horas };
}

// Arma la frase del rango. Todos los días no nombra un solo día.
function fraseRango(rango) {
  if (rango.dia === 'todos') return 'de ' + rango.desde + ' a ' + rango.hasta + ', todos los días';
  return 'el ' + rango.dia + ' de ' + rango.desde + ' a ' + rango.hasta;
}

// Saca esas horas del entrenador. Los pedidos y las recuperaciones de esas horas salen con ellas.
async function sacarTurnos(idEntrenador, dia, horas) {
  const conexion = await base.getConnection();
  try {
    await conexion.beginTransaction();
    const marcas = horas.map(() => '?').join(', ');
    const filtroDia = dia === 'todos' ? '' : ' AND dia = ?';
    const parametros = dia === 'todos' ? [idEntrenador, ...horas] : [idEntrenador, ...horas, dia];
    const [turnos] = await conexion.query(
      'SELECT id_turno FROM TURNO WHERE id_entrenador = ? AND TIME_FORMAT(hora, \'%H:%i\') IN (' + marcas + ')' + filtroDia + ' FOR UPDATE',
      parametros
    );
    const ids = turnos.map((fila) => fila.id_turno);
    if (ids.length === 0) {
      await conexion.rollback();
      return 0;
    }
    const lista = ids.map(() => '?').join(', ');
    await conexion.query(
      'DELETE FROM RECUPERACION WHERE id_turno IN (' + lista + ') OR id_turno_recuperacion IN (' + lista + ')',
      [...ids, ...ids]
    );
    await conexion.query('DELETE FROM SOLICITUD WHERE id_turno IN (' + lista + ')', ids);
    await conexion.query('DELETE FROM TURNO WHERE id_turno IN (' + lista + ')', ids);
    await conexion.commit();
    return ids.length;
  } catch (error) {
    await conexion.rollback();
    throw error;
  } finally {
    conexion.release();
  }
}

// Arma la agenda con los turnos de este entrenador y el aviso.
async function paginaAgenda(req, res, aviso) {
  await soltarHorariosFijos();
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  const [turnos] = await base.query(
    'SELECT t.dia, TIME_FORMAT(t.hora, \'%H:%i\') AS hora, t.cupo, t.tipo, ' +
    '(SELECT COUNT(*) FROM SOLICITUD s WHERE s.id_turno = t.id_turno AND s.estado = \'aceptada\') AS aceptadas ' +
    'FROM TURNO t WHERE t.id_entrenador = ? ' +
    'ORDER BY FIELD(t.dia, \'lunes\', \'martes\', \'miercoles\', \'jueves\', \'viernes\', \'sabado\', \'domingo\'), t.hora',
    [idEntrenador]
  );
  let filas = '';
  for (const fila of turnos) {
    const lugares = fila.cupo - fila.aceptadas;
    const siguiente = horaSiguiente(fila.hora);
    const sacar = siguiente === ''
      ? ''
      : '<form method="get" action="/entrenador/agenda.html">' +
        '<input type="hidden" name="sacar" value="1">' +
        '<input type="hidden" name="dia" value="' + texto(fila.dia) + '">' +
        '<input type="hidden" name="desde" value="' + texto(fila.hora) + '">' +
        '<input type="hidden" name="hasta" value="' + siguiente + '">' +
        '<button type="submit">Sacar</button></form>';
    filas +=
      '<tr><td>' + texto(fila.dia) + '</td>' +
      '<td>' + texto(fila.hora) + '</td>' +
      '<td>' + fila.cupo + '</td>' +
      '<td>' + texto(fila.tipo) + '</td>' +
      '<td>' + fila.aceptadas + '</td>' +
      '<td>' + (lugares < 0 ? 0 : lugares) + '</td>' +
      '<td>' + sacar + '</td></tr>';
  }
  if (turnos.length === 0) {
    filas = '<tr><td colspan="7">No hay turnos de este entrenador.</td></tr>';
  }
  let confirmar = '';
  if (req.query.sacar === '1') {
    const rango = rangoPedido(req.query);
    if (!rango) {
      aviso = aviso || 'Faltan día o horario.';
    } else {
      confirmar =
        '<form method="post" action="/entrenador/agenda/sacar">' +
        '<input type="hidden" name="confirmar" value="si">' +
        '<input type="hidden" name="dia" value="' + texto(rango.dia) + '">' +
        '<input type="hidden" name="desde" value="' + texto(rango.desde) + '">' +
        '<input type="hidden" name="hasta" value="' + texto(rango.hasta) + '">' +
        '<p>¿Sacás ' + texto(fraseRango(rango)) + '?</p>' +
        '<button type="submit">Confirmar</button></form>' +
        '<form method="get" action="/entrenador/agenda.html"><button type="submit">Volver</button></form>';
    }
  }
  let pagina = fs.readFileSync(path.join(paginas, 'entrenador', 'agenda.html'), 'utf8');
  pagina = pagina.replace('<tbody id="lista-turnos"></tbody>', '<tbody id="lista-turnos">' + filas + '</tbody>');
  pagina = pagina.replace('<div id="confirmar-sacar"></div>', '<div id="confirmar-sacar">' + confirmar + '</div>');
  res.send(pagina.replace('<p id="aviso"></p>', '<p id="aviso">' + texto(aviso) + '</p>'));
}

// Guarda el rango del entrenador de la sesión. Cada hora queda en su turno.
// Otro entrenador puede guardar las mismas horas.
app.post('/entrenador/agenda', async (req, res) => {
  const dia = String(req.body.dia || '');
  const desde = String(req.body.desde || '');
  const hasta = String(req.body.hasta || '');
  const cupo = Number(req.body.cupo);
  const tipo = String(req.body.tipo || '');
  const horas = horasDelRango(desde, hasta);
  const inicio = minutosHora(desde);
  const fin = minutosHora(hasta);
  if (!dias.includes(dia) || horas.length === 0 || !Number.isInteger(cupo) || cupo < 1 || (tipo !== 'libre' && tipo !== 'con entrenador')) {
    await paginaAgenda(req, res, 'Faltan día, horario, cupo o tipo.');
    return;
  }
  if (!desde.endsWith(':00') || !hasta.endsWith(':00')) {
    await paginaAgenda(req, res, 'Las horas se toman en punto.');
    return;
  }
  if (fin - inicio > 18 * 60) {
    await paginaAgenda(req, res, 'El rango es demasiado largo.');
    return;
  }
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  if (idEntrenador === null) {
    await paginaAgenda(req, res, 'Esta sesión no tiene entrenador.');
    return;
  }
  const conexion = await base.getConnection();
  try {
    await conexion.beginTransaction();
    const marcas = horas.map(() => '?').join(', ');
    const [existentes] = await conexion.query(
      'SELECT TIME_FORMAT(hora, \'%H:%i\') AS hora FROM TURNO WHERE id_entrenador = ? AND dia = ? AND TIME_FORMAT(hora, \'%H:%i\') IN (' + marcas + ') FOR UPDATE',
      [idEntrenador, dia, ...horas]
    );
    const ya = new Set(existentes.map((fila) => fila.hora));
    for (const hora of horas) {
      if (ya.has(hora)) continue;
      await conexion.query(
        'INSERT INTO TURNO (id_entrenador, dia, hora, cupo, tipo) VALUES (?, ?, ?, ?, ?)',
        [idEntrenador, dia, hora, cupo, tipo]
      );
    }
    await conexion.commit();
    const nuevas = horas.length - ya.size;
    const aviso = nuevas === 0 ? 'Esas horas ya están en tu agenda.' : (ya.size === 0 ? 'Quedó guardado.' : 'Quedó guardado. Algunas horas ya estaban.');
    await paginaAgenda(req, res, aviso);
  } catch (error) {
    await conexion.rollback();
    res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
  } finally {
    conexion.release();
  }
});

// Saca un rango del entrenador de la sesión. Pide confirmación antes de sacarlo.
app.post('/entrenador/agenda/sacar', async (req, res) => {
  const rango = rangoPedido(req.body);
  if (req.body.confirmar !== 'si' || !rango) {
    const consulta = rango
      ? '?sacar=1&dia=' + encodeURIComponent(rango.dia) + '&desde=' + encodeURIComponent(rango.desde) + '&hasta=' + encodeURIComponent(rango.hasta)
      : '';
    res.redirect(303, '/entrenador/agenda.html' + consulta);
    return;
  }
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  if (idEntrenador === null) {
    await paginaAgenda(req, res, 'Esta sesión no tiene entrenador.');
    return;
  }
  try {
    const sacados = await sacarTurnos(idEntrenador, rango.dia, rango.horas);
    res.redirect(303, '/entrenador/agenda.html?aviso=' + (sacados === 0 ? 'falta' : 'sacado'));
  } catch (error) {
    res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
  }
});

// Muestra los turnos y pedidos del practicante de la sesión.
async function paginaHorariosPracticante(req, res, aviso) {
  await soltarHorariosFijos();
  let pagina = fs.readFileSync(
    path.join(paginas, 'practicante', 'horarios.html'),
    'utf8'
  );

  // Lee los turnos de todos los entrenadores. Los lugares son el cupo menos las aceptadas.
  const [turnos] = await base.query(`
    SELECT
      t.id_turno,
      t.dia,
      TIME_FORMAT(t.hora, '%H:%i') AS hora,
      u.nombre AS entrenador,
      t.tipo,
      GREATEST(t.cupo - (
        SELECT COUNT(*)
        FROM SOLICITUD s
        WHERE s.id_turno = t.id_turno
          AND s.estado = 'aceptada'
      ), 0) AS lugares,
      EXISTS (
        SELECT 1
        FROM SOLICITUD s
        WHERE s.id_turno = t.id_turno
          AND s.id_practicante = p.id_practicante
          AND s.estado IN ('pendiente', 'aceptada')
      ) AS solicitado,
      EXISTS (
        SELECT 1
        FROM SOLICITUD s
        JOIN TURNO otro ON otro.id_turno = s.id_turno
        WHERE s.id_practicante = p.id_practicante
          AND s.estado IN ('pendiente', 'aceptada')
          AND otro.dia = t.dia
          AND otro.hora = t.hora
          AND otro.id_turno <> t.id_turno
      ) AS ocupado
    FROM TURNO t
    JOIN ENTRENADOR e ON e.id_entrenador = t.id_entrenador
    JOIN USUARIO u ON u.id_usuario = e.id_usuario
    JOIN PRACTICANTE p ON p.id_usuario = ?
    ORDER BY FIELD(t.dia, 'lunes', 'martes', 'miercoles',
      'jueves', 'viernes', 'sabado', 'domingo'), t.hora, u.nombre
  `, [req.session.id_usuario]);

  let filasTurnos = '';

  for (const fila of turnos) {
    const boton = fila.solicitado
      ? 'Ya solicitado'
      : (fila.ocupado
        ? 'Ya tenés esta hora'
        : '<form method="post" action="/practicante/horarios">' +
          '<input type="hidden" name="id_turno" value="' +
          fila.id_turno + '">' +
          '<button type="submit">Pedir</button>' +
        '</form>');

    filasTurnos +=
      '<tr>' +
        '<td>' + texto(fila.dia) + '</td>' +
        '<td>' + texto(fila.hora) + '</td>' +
        '<td>' + texto(fila.entrenador) + '</td>' +
        '<td>' + texto(fila.tipo) + '</td>' +
        '<td>' + fila.lugares + '</td>' +
        '<td>' + boton + '</td>' +
      '</tr>';
  }

  if (turnos.length === 0) {
    filasTurnos = '<tr><td colspan="6">No hay turnos disponibles.</td></tr>';
  }

  // Lee los pedidos de esta sesión, del más nuevo al más viejo.
  const [pedidos] = await base.query(`
    SELECT
      t.dia,
      TIME_FORMAT(t.hora, '%H:%i') AS hora,
      u.nombre AS entrenador,
      s.estado
    FROM SOLICITUD s
    JOIN TURNO t ON t.id_turno = s.id_turno
    JOIN ENTRENADOR e ON e.id_entrenador = t.id_entrenador
    JOIN USUARIO u ON u.id_usuario = e.id_usuario
    JOIN PRACTICANTE p ON p.id_practicante = s.id_practicante
    WHERE p.id_usuario = ?
    ORDER BY s.id_solicitud DESC
  `, [req.session.id_usuario]);

  let filasPedidos = '';

  for (const fila of pedidos) {
    filasPedidos +=
      '<tr>' +
        '<td>' + texto(fila.dia) + '</td>' +
        '<td>' + texto(fila.hora) + '</td>' +
        '<td>' + texto(fila.entrenador) + '</td>' +
        '<td>' + texto(fila.estado) + '</td>' +
      '</tr>';
  }

  if (pedidos.length === 0) {
    filasPedidos = '<tr><td colspan="4">No hay solicitudes realizadas.</td></tr>';
  }

  pagina = pagina.replace(
    '<tbody id="lista-turnos"></tbody>',
    () => '<tbody id="lista-turnos">' + filasTurnos + '</tbody>'
  );

  pagina = pagina.replace(
    '<tbody id="lista-pedidos"></tbody>',
    () => '<tbody id="lista-pedidos">' + filasPedidos + '</tbody>'
  );

  const dia = diaDeHoy();
  const [fijosHoy] = await base.query(
    'SELECT p.id_practicante, t.id_turno, TIME_FORMAT(t.hora, \'%H:%i\') AS hora, u.nombre AS entrenador FROM SOLICITUD s ' +
    'JOIN TURNO t ON t.id_turno = s.id_turno JOIN ENTRENADOR e ON e.id_entrenador = t.id_entrenador ' +
    'JOIN USUARIO u ON u.id_usuario = e.id_usuario JOIN PRACTICANTE p ON p.id_practicante = s.id_practicante ' +
    'WHERE p.id_usuario = ? AND s.estado = \'aceptada\' AND t.dia = ? ORDER BY t.hora',
    [req.session.id_usuario, dia]
  );
  const [yaHoy] = await base.query(
    'SELECT r.id_turno, TIME_FORMAT(tr.hora, \'%H:%i\') AS hora, r.motivo FROM RECUPERACION r ' +
    'JOIN TURNO tr ON tr.id_turno = r.id_turno_recuperacion ' +
    'JOIN PRACTICANTE p ON p.id_practicante = r.id_practicante ' +
    'WHERE p.id_usuario = ? AND r.fecha = CURDATE()',
    [req.session.id_usuario]
  );
  const [ocupadasHoy] = await base.query(
    'SELECT TIME_FORMAT(t.hora, \'%H:%i\') AS hora FROM SOLICITUD s JOIN TURNO t ON t.id_turno = s.id_turno ' +
    'JOIN PRACTICANTE p ON p.id_practicante = s.id_practicante ' +
    'WHERE p.id_usuario = ? AND s.estado IN (\'pendiente\', \'aceptada\') AND t.dia = ?',
    [req.session.id_usuario, dia]
  );
  const tomadas = new Set(ocupadasHoy.map((fila) => fila.hora));
  let hoyHtml = '<p>Hoy no te toca un horario.</p>';
  if (fijosHoy.length > 0) {
    hoyHtml = '';
    for (const fijo of fijosHoy) {
      const hecho = yaHoy.find((fila) => fila.id_turno === fijo.id_turno);
      if (hecho) {
        hoyHtml += '<p>' + texto(fijo.hora) + ' pasa a las ' + texto(hecho.hora) + '. ' + texto(hecho.motivo) + '</p>';
        continue;
      }
      const [despues] = await base.query(
        'SELECT t.id_turno, TIME_FORMAT(t.hora, \'%H:%i\') AS hora, t.cupo, ' +
        '(SELECT COUNT(*) FROM SOLICITUD s WHERE s.id_turno = t.id_turno AND s.estado = \'aceptada\') AS aceptadas, ' +
        '(SELECT COUNT(*) FROM RECUPERACION r WHERE r.id_turno = t.id_turno AND r.fecha = CURDATE()) AS se_van, ' +
        '(SELECT COUNT(*) FROM RECUPERACION r WHERE r.id_turno_recuperacion = t.id_turno AND r.fecha = CURDATE()) AS llegan ' +
        'FROM TURNO t JOIN TURNO fijo ON fijo.id_turno = ? ' +
        'WHERE t.id_entrenador = fijo.id_entrenador AND t.dia = fijo.dia AND t.hora > fijo.hora ORDER BY t.hora',
        [fijo.id_turno]
      );
      const libres = despues.filter((fila) => fila.cupo - fila.aceptadas + Number(fila.se_van) - Number(fila.llegan) > 0 && !tomadas.has(fila.hora));
      if (libres.length === 0) {
        hoyHtml += '<p>' + texto(fijo.hora) + '. No hay un horario más tarde.</p>';
        continue;
      }
      let opciones = '';
      for (const fila of libres) {
        opciones += '<option value="' + fila.id_turno + '">' + texto(fila.hora) + '</option>';
      }
      hoyHtml +=
        '<form method="post" action="/practicante/recuperacion">' +
        '<input type="hidden" name="id_turno" value="' + fijo.id_turno + '">' +
        '<p>' + texto(fijo.hora) + '. ' + texto(fijo.entrenador) + '</p>' +
        '<p><label for="motivo-' + fijo.id_turno + '">Motivo</label>' +
        '<input id="motivo-' + fijo.id_turno + '" name="motivo" type="text" maxlength="255" required></p>' +
        '<p><label for="hora-' + fijo.id_turno + '">Horario</label>' +
        '<select id="hora-' + fijo.id_turno + '" name="id_turno_recuperacion">' + opciones + '</select></p>' +
        '<button type="submit">Recuperar</button></form>';
    }
  }

  pagina = pagina.replace('<div id="hoy"></div>', '<div id="hoy">' + hoyHtml + '</div>');

  res.send(pagina.replace(
    '<p id="aviso"></p>',
    () => '<p id="aviso">' + texto(aviso) + '</p>'
  ));
}

// Guarda una solicitud pendiente del practicante de la sesión.
app.post('/practicante/horarios', async (req, res) => {
  const idTurno = Number(req.body.id_turno);
  const destino = '/practicante/horarios.html?aviso=';

  if (!Number.isInteger(idTurno) || idTurno <= 0) {
    res.redirect(303, destino + 'invalido');
    return;
  }

  try {
    const [practicantes] = await base.query(
      'SELECT p.id_practicante, p.id_entrenador, p.estado, EXISTS (' +
      'SELECT 1 FROM MOVIMIENTO m WHERE m.id_practicante = p.id_practicante AND m.tipo = \'cobro\' ' +
      'AND m.fecha >= DATE_FORMAT(CURDATE(), \'%Y-%m-01\') ' +
      'AND m.fecha < DATE_ADD(DATE_FORMAT(CURDATE(), \'%Y-%m-01\'), INTERVAL 1 MONTH)) AS cuota ' +
      'FROM PRACTICANTE p WHERE p.id_usuario = ?',
      [req.session.id_usuario]
    );

    if (practicantes.length === 0) {
      res.redirect(303, destino + 'invalido');
      return;
    }

    const practicante = practicantes[0];
    if (practicante.estado === 'inactivo') {
      res.redirect(303, destino + 'inactivo');
      return;
    }
    if (!practicante.cuota) {
      res.redirect(303, destino + 'sin_cuota');
      return;
    }

    const [turnos] = await base.query(
      'SELECT id_turno, dia, hora FROM TURNO WHERE id_turno = ?',
      [idTurno]
    );

    if (turnos.length === 0) {
      res.redirect(303, destino + 'invalido');
      return;
    }

    // Una pendiente o una aceptada no se vuelve a pedir. Una rechazada sí.
    const [existentes] = await base.query(`
      SELECT id_solicitud
      FROM SOLICITUD
      WHERE id_practicante = ?
        AND id_turno = ?
        AND estado IN ('pendiente', 'aceptada')
    `, [practicante.id_practicante, idTurno]);

    if (existentes.length > 0) {
      res.redirect(303, destino + 'duplicado');
      return;
    }

    // La misma hora con otro entrenador no se puede pedir: no entrena en dos lugares a la vez.
    const [cruce] = await base.query(
      'SELECT 1 FROM SOLICITUD s JOIN TURNO t ON t.id_turno = s.id_turno ' +
      'WHERE s.id_practicante = ? AND s.estado IN (\'pendiente\', \'aceptada\') ' +
      'AND t.dia = ? AND t.hora = ? AND t.id_turno <> ?',
      [practicante.id_practicante, turnos[0].dia, turnos[0].hora, idTurno]
    );
    if (cruce.length > 0) {
      res.redirect(303, destino + 'ocupado');
      return;
    }

    await base.query(
      'INSERT INTO SOLICITUD (id_practicante, id_turno, estado) VALUES (?, ?, ?)',
      [practicante.id_practicante, idTurno, 'pendiente']
    );

    res.redirect(303, destino + 'solicitado');

  } catch (error) {
    res.status(500).send(
      '<p>No se pudo guardar. ' + texto(error.message) + '</p>'
    );
  }
});

// Guarda el cambio de hoy. El horario fijo queda aceptado.
app.post('/practicante/recuperacion', async (req, res) => {
  const idTurno = Number(req.body.id_turno);
  const idNuevo = Number(req.body.id_turno_recuperacion);
  const motivo = String(req.body.motivo || '').trim();
  const destino = '/practicante/horarios.html?aviso=';
  if (!Number.isInteger(idTurno) || idTurno <= 0 || !Number.isInteger(idNuevo) || idNuevo <= 0 || motivo === '' || motivo.length > 255) {
    res.redirect(303, destino + 'invalido');
    return;
  }
  const conexion = await base.getConnection();
  try {
    await conexion.beginTransaction();
    const [fijo] = await conexion.query(
      'SELECT s.id_practicante, t.id_entrenador, t.dia, t.hora FROM SOLICITUD s ' +
      'JOIN TURNO t ON t.id_turno = s.id_turno JOIN PRACTICANTE p ON p.id_practicante = s.id_practicante ' +
      'WHERE s.id_turno = ? AND s.estado = \'aceptada\' AND p.id_usuario = ? AND t.dia = ? FOR UPDATE',
      [idTurno, req.session.id_usuario, diaDeHoy()]
    );
    if (fijo.length === 0) {
      await conexion.rollback();
      res.redirect(303, destino + 'invalido');
      return;
    }
    const [ya] = await conexion.query(
      'SELECT id_recuperacion FROM RECUPERACION WHERE id_practicante = ? AND id_turno = ? AND fecha = CURDATE()',
      [fijo[0].id_practicante, idTurno]
    );
    if (ya.length > 0) {
      await conexion.rollback();
      res.redirect(303, destino + 'ya_hoy');
      return;
    }
    const [nuevo] = await conexion.query(
      'SELECT id_turno, cupo, hora FROM TURNO WHERE id_turno = ? AND id_entrenador = ? AND dia = ? AND hora > ? FOR UPDATE',
      [idNuevo, fijo[0].id_entrenador, fijo[0].dia, fijo[0].hora]
    );
    if (nuevo.length === 0) {
      await conexion.rollback();
      res.redirect(303, destino + 'sin_tarde');
      return;
    }
    const [cruce] = await conexion.query(
      'SELECT 1 FROM SOLICITUD s JOIN TURNO t ON t.id_turno = s.id_turno ' +
      'WHERE s.id_practicante = ? AND s.estado IN (\'pendiente\', \'aceptada\') AND t.dia = ? AND t.hora = ? AND s.id_turno <> ?',
      [fijo[0].id_practicante, fijo[0].dia, nuevo[0].hora, idTurno]
    );
    if (cruce.length > 0) {
      await conexion.rollback();
      res.redirect(303, destino + 'ocupada');
      return;
    }
    const [ocupados] = await conexion.query(
      'SELECT (SELECT COUNT(*) FROM SOLICITUD s WHERE s.id_turno = ? AND s.estado = \'aceptada\') ' +
      '- (SELECT COUNT(*) FROM RECUPERACION r WHERE r.id_turno = ? AND r.fecha = CURDATE()) ' +
      '+ (SELECT COUNT(*) FROM RECUPERACION r WHERE r.id_turno_recuperacion = ? AND r.fecha = CURDATE()) AS n',
      [idNuevo, idNuevo, idNuevo]
    );
    if (Number(ocupados[0].n) >= nuevo[0].cupo) {
      await conexion.rollback();
      res.redirect(303, destino + 'sin_lugar');
      return;
    }
    await conexion.query(
      'INSERT INTO RECUPERACION (id_practicante, id_turno, id_turno_recuperacion, fecha, motivo) VALUES (?, ?, ?, CURDATE(), ?)',
      [fijo[0].id_practicante, idTurno, idNuevo, motivo]
    );
    await conexion.commit();
    res.redirect(303, destino + 'recuperado');
  } catch (error) {
    await conexion.rollback();
    res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
  } finally {
    conexion.release();
  }
});

// Muestra las rutinas asignadas al practicante de la sesión.
async function paginaRutinaPracticante(req, res) {
  await cerrarRutinasDelDia();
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
  let contenido = '';

  for (const rutina of rutinas) {
    const ejerciciosRutina = ejercicios.filter(
      e => e.id_rutina === rutina.id_rutina
    );

    let filas = '';

    for (const ejercicio of ejerciciosRutina) {
      filas +=
        '<tr>' +
          '<td>' + ejercicio.orden + '</td>' +
          '<td>' + iconoEjercicio(ejercicio.ejercicio) + texto(ejercicio.ejercicio) + '</td>' +
          '<td>' + ejercicio.series + '</td>' +
          '<td>' + ejercicio.repeticiones + '</td>' +
        '</tr>';
    }

    if (ejerciciosRutina.length === 0) {
      filas = '<tr><td colspan="4">No hay ejercicios en esta rutina.</td></tr>';
    }

    contenido +=
      '<section>' +
        '<h2>' + texto(rutina.nombre) + '</h2>' +
        '<table>' +
          '<thead>' +
            '<tr>' +
              '<th>Orden</th>' +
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

  // Saca el aviso vacío y deja las rutinas de esta sesión.
  pagina = pagina.replace(
    '<p id="sin-rutina">No hay una rutina asignada.</p>',
    () => contenido
  );
  const [practicante] = await base.query(
    'SELECT id_practicante FROM PRACTICANTE WHERE id_usuario = ?',
    [req.session.id_usuario]
  );
  const semana = practicante.length === 0 ? '' : await semanaEntrenada(practicante[0].id_practicante);
  pagina = pagina.replace('<div id="semana-entrenada"></div>', '<div id="semana-entrenada">' + semana + '</div>');

  res.send(pagina);
}

// Muestra las preguntas y respuestas del practicante de la sesión.
async function paginaConsultaPracticante(req, res, aviso) {
  let pagina = fs.readFileSync(
    path.join(paginas, 'practicante', 'consulta.html'),
    'utf8'
  );

  // Lee únicamente las consultas del practicante que inició sesión.
  const [consultas] = await base.query(`
    SELECT
      c.id_consulta,
      c.pregunta,
      c.respuesta
    FROM CONSULTA c
    JOIN PRACTICANTE p ON p.id_practicante = c.id_practicante
    WHERE p.id_usuario = ?
    ORDER BY c.id_consulta DESC
  `, [req.session.id_usuario]);

  let filas = '';

  // Muestra cada pregunta junto con su respuesta, si existe.
  for (const consulta of consultas) {
    const respuesta = consulta.respuesta
      ? texto(consulta.respuesta)
      : 'Pendiente de respuesta';

    filas +=
      '<tr>' +
        '<td>' + texto(consulta.pregunta) + '</td>' +
        '<td>' + respuesta + '</td>' +
      '</tr>';
  }

  if (consultas.length === 0) {
    filas = '<tr><td colspan="2">No hay consultas realizadas.</td></tr>';
  }

  pagina = pagina.replace(
    '<tbody id="lista-consultas"></tbody>',
    () => '<tbody id="lista-consultas">' + filas + '</tbody>'
  );

  res.send(pagina.replace(
    '<p id="aviso"></p>',
    () => '<p id="aviso">' + texto(aviso) + '</p>'
  ));
}

// Guarda una pregunta del practicante para su entrenador asignado.
app.post('/practicante/consulta', async (req, res) => {
  const pregunta = String(req.body.pregunta || '').trim();
  const destino = '/practicante/menu.html?aviso=';

  // Valida la longitud de la pregunta.
  if (pregunta === '' || pregunta.length > 255) {
    res.redirect(303, destino + 'invalida');
    return;
  }

  try {
    // Obtiene el practicante y su entrenador mediante la sesión.
    const [practicantes] = await base.query(
      'SELECT id_practicante, id_entrenador FROM PRACTICANTE WHERE id_usuario = ?',
      [req.session.id_usuario]
    );

    if (practicantes.length === 0) {
      res.redirect(303, destino + 'sin_entrenador');
      return;
    }

    const practicante = practicantes[0];

    // Guarda la pregunta sin respuesta inicial.
    await base.query(
      'INSERT INTO CONSULTA (id_practicante, id_entrenador, pregunta, respuesta) VALUES (?, ?, ?, NULL)',
      [
        practicante.id_practicante,
        practicante.id_entrenador,
        pregunta
      ]
    );

    res.redirect(303, destino + 'enviada');

  } catch (error) {
    res.status(500).send(
      '<p>No se pudo guardar. ' + texto(error.message) + '</p>'
    );
  }
});

// Arma la lista de pedidos pendientes de este entrenador.
// Aceptar o rechazar primero pide confirmación. Lo ya decidido no se lista.
async function paginaSolicitudes(req, res, aviso) {
  await soltarHorariosFijos();
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  const confirmar = Number(req.query.confirmar);
  const accion = req.query.accion === 'rechazar' ? 'rechazar' : 'aceptar';
  const [pedidos] = await base.query(
    'SELECT s.id_solicitud, u.nombre, t.dia, TIME_FORMAT(t.hora, \'%H:%i\') AS hora ' +
    'FROM SOLICITUD s ' +
    'JOIN TURNO t ON t.id_turno = s.id_turno ' +
    'JOIN PRACTICANTE p ON p.id_practicante = s.id_practicante ' +
    'JOIN USUARIO u ON u.id_usuario = p.id_usuario ' +
    'WHERE t.id_entrenador = ? AND s.estado = \'pendiente\' ' +
    'ORDER BY s.id_solicitud DESC',
    [idEntrenador]
  );
  let filas = '';
  for (const fila of pedidos) {
    const oculto = '<input type="hidden" name="id_solicitud" value="' + fila.id_solicitud + '">';
    let acciones = '';
    if (confirmar === fila.id_solicitud) {
      const pregunta = accion === 'rechazar' ? '¿Rechazás este pedido?' : '¿Aceptás este pedido?';
      const ruta = accion === 'rechazar' ? '/entrenador/solicitudes/rechazar' : '/entrenador/solicitudes/aceptar';
      acciones =
        '<p>' + pregunta + '</p>' +
        '<form method="post" action="' + ruta + '">' + oculto +
        '<input type="hidden" name="confirmar" value="si">' +
        '<button type="submit">Confirmar</button></form>' +
        '<form method="get" action="/entrenador/solicitudes.html"><button type="submit">Volver</button></form>';
    } else {
      acciones =
        '<form method="get" action="/entrenador/solicitudes.html">' +
        '<input type="hidden" name="confirmar" value="' + fila.id_solicitud + '">' +
        '<input type="hidden" name="accion" value="aceptar">' +
        '<button type="submit">Aceptar</button></form>' +
        '<form method="get" action="/entrenador/solicitudes.html">' +
        '<input type="hidden" name="confirmar" value="' + fila.id_solicitud + '">' +
        '<input type="hidden" name="accion" value="rechazar">' +
        '<button type="submit">Rechazar</button></form>';
    }
    filas +=
      '<tr>' +
      '<td>' + texto(fila.nombre) + '</td>' +
      '<td>' + texto(fila.dia) + ' ' + texto(fila.hora) + '</td>' +
      '<td>' + acciones + '</td></tr>';
  }
  if (pedidos.length === 0) {
    filas = '<tr><td colspan="3">No hay pedidos.</td></tr>';
  }
  let pagina = fs.readFileSync(path.join(paginas, 'entrenador', 'solicitudes.html'), 'utf8');
  pagina = pagina.replace('<tbody id="lista-solicitudes"></tbody>', '<tbody id="lista-solicitudes">' + filas + '</tbody>');
  res.send(pagina.replace('<p id="aviso-cupo"></p>', '<p id="aviso-cupo">' + texto(aviso) + '</p>'));
}

// Pasa el pedido a aceptada si queda lugar. Si no, no cambia el estado.
async function aceptarSolicitud(req, res) {
  const idSolicitud = Number(req.body.id_solicitud);
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  const destino = '/entrenador/solicitudes.html?aviso=';
  if (idEntrenador === null || !Number.isInteger(idSolicitud) || idSolicitud <= 0) {
    res.redirect(303, destino + 'ajena');
    return;
  }
  if (req.body.confirmar !== 'si') {
    res.redirect(303, '/entrenador/solicitudes.html?confirmar=' + idSolicitud + '&accion=aceptar');
    return;
  }
  const conexion = await base.getConnection();
  try {
    await conexion.beginTransaction();
    const [fila] = await conexion.query(
      'SELECT s.estado, s.id_turno, s.id_practicante, t.dia, t.hora, t.cupo, p.estado AS ficha, EXISTS (' +
      'SELECT 1 FROM MOVIMIENTO m WHERE m.id_practicante = p.id_practicante AND m.tipo = \'cobro\' ' +
      'AND m.fecha >= DATE_FORMAT(CURDATE(), \'%Y-%m-01\') ' +
      'AND m.fecha < DATE_ADD(DATE_FORMAT(CURDATE(), \'%Y-%m-01\'), INTERVAL 1 MONTH)) AS cuota ' +
      'FROM SOLICITUD s JOIN TURNO t ON t.id_turno = s.id_turno ' +
      'JOIN PRACTICANTE p ON p.id_practicante = s.id_practicante ' +
      'WHERE s.id_solicitud = ? AND t.id_entrenador = ? FOR UPDATE',
      [idSolicitud, idEntrenador]
    );
    if (fila.length === 0) {
      await conexion.rollback();
      res.redirect(303, destino + 'ajena');
      return;
    }
    if (fila[0].estado === 'aceptada') {
      await conexion.rollback();
      res.redirect(303, destino + 'ya');
      return;
    }
    if (fila[0].ficha === 'inactivo') {
      await conexion.rollback();
      res.redirect(303, destino + 'inactivo');
      return;
    }
    if (!fila[0].cuota) {
      await conexion.rollback();
      res.redirect(303, destino + 'sin_cuota');
      return;
    }
    const [cuenta] = await conexion.query(
      'SELECT COUNT(*) AS aceptadas FROM SOLICITUD WHERE id_turno = ? AND estado = \'aceptada\' FOR UPDATE',
      [fila[0].id_turno]
    );
    if (cuenta[0].aceptadas >= fila[0].cupo) {
      await conexion.rollback();
      res.redirect(303, destino + 'lleno');
      return;
    }
    const [cruce] = await conexion.query(
      'SELECT 1 FROM SOLICITUD s JOIN TURNO t ON t.id_turno = s.id_turno ' +
      'WHERE s.id_practicante = ? AND s.estado = \'aceptada\' AND t.dia = ? AND t.hora = ? AND s.id_solicitud <> ? FOR UPDATE',
      [fila[0].id_practicante, fila[0].dia, fila[0].hora, idSolicitud]
    );
    if (cruce.length > 0) {
      await conexion.rollback();
      res.redirect(303, destino + 'ocupada');
      return;
    }
    await conexion.query(
      'UPDATE SOLICITUD SET estado = \'aceptada\' WHERE id_solicitud = ?',
      [idSolicitud]
    );
    await conexion.commit();
    res.redirect(303, destino + 'aceptada');
  } catch (error) {
    await conexion.rollback();
    res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
  } finally {
    conexion.release();
  }
}

app.post('/entrenador/solicitudes/aceptar', async (req, res) => {
  await aceptarSolicitud(req, res);
});

// Pasa el pedido a rechazada. Si estaba aceptada, el lugar queda libre.
app.post('/entrenador/solicitudes/rechazar', async (req, res) => {
  const idSolicitud = Number(req.body.id_solicitud);
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  const destino = '/entrenador/solicitudes.html?aviso=';
  if (idEntrenador === null || !Number.isInteger(idSolicitud) || idSolicitud <= 0) {
    res.redirect(303, destino + 'ajena');
    return;
  }
  if (req.body.confirmar !== 'si') {
    res.redirect(303, '/entrenador/solicitudes.html?confirmar=' + idSolicitud + '&accion=rechazar');
    return;
  }
  try {
    const [fila] = await base.query(
      'SELECT s.estado FROM SOLICITUD s JOIN TURNO t ON t.id_turno = s.id_turno ' +
      'WHERE s.id_solicitud = ? AND t.id_entrenador = ?',
      [idSolicitud, idEntrenador]
    );
    if (fila.length === 0) {
      res.redirect(303, destino + 'ajena');
      return;
    }
    if (fila[0].estado === 'rechazada') {
      res.redirect(303, destino + 'ya');
      return;
    }
    await base.query(
      'UPDATE SOLICITUD SET estado = \'rechazada\' WHERE id_solicitud = ?',
      [idSolicitud]
    );
    res.redirect(303, destino + 'rechazada');
  } catch (error) {
    res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
  }
});

// Arma las preguntas de este entrenador, con el campo de respuesta en cada fila.
async function paginaConsultas(req, res, aviso) {
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  const [consultas] = await base.query(
    'SELECT id_consulta, pregunta, respuesta FROM CONSULTA WHERE id_entrenador = ? ORDER BY id_consulta DESC',
    [idEntrenador]
  );
  let filas = '';
  for (const fila of consultas) {
    const valor = texto(fila.respuesta || '').replace(/"/g, '&quot;');
    filas +=
      '<tr>' +
      '<td>' + texto(fila.pregunta) + '</td>' +
      '<td><form method="post" action="/entrenador/consultas">' +
      '<input type="hidden" name="id_consulta" value="' + fila.id_consulta + '">' +
      '<input name="respuesta" maxlength="255" value="' + valor + '">' +
      '<button type="submit">Guardar</button></form></td>' +
      '</tr>';
  }
  if (consultas.length === 0) {
    filas = '<tr><td colspan="2">No hay consultas.</td></tr>';
  }
  let pagina = fs.readFileSync(path.join(paginas, 'entrenador', 'consultas.html'), 'utf8');
  pagina = pagina.replace('<tbody id="lista-consultas"></tbody>', '<tbody id="lista-consultas">' + filas + '</tbody>');
  res.send(pagina.replace('<p id="aviso"></p>', '<p id="aviso">' + texto(aviso) + '</p>'));
}

// Vuelve al inicio del entrenador y deja abiertas la consulta y la conversación con el administrador.
function menuEntrenador(aviso, idPracticante, idAdministrador) {
  let destino = '/entrenador/menu.html?aviso=' + aviso;
  const id = Number(idPracticante);
  if (Number.isInteger(id) && id > 0) destino += '&chat=' + id;
  const admin = Number(idAdministrador);
  if (Number.isInteger(admin) && admin > 0) destino += '&con=' + admin;
  return destino;
}

// Arma la dirección del inicio del entrenador con la consulta y la conversación que siguen abiertas.
function enlaceEntrenador(idPracticante, idAdministrador) {
  const partes = [];
  if (idPracticante > 0) partes.push('chat=' + idPracticante);
  if (idAdministrador > 0) partes.push('con=' + idAdministrador);
  return '/entrenador/menu.html' + (partes.length === 0 ? '' : '?' + partes.join('&'));
}

// Vuelve al inicio del administrador y deja abierta la conversación con ese entrenador.
function menuAdministrador(aviso, idEntrenador) {
  let destino = '/administrador/menu.html?aviso=' + aviso;
  const id = Number(idEntrenador);
  if (Number.isInteger(id) && id > 0) destino += '&chat=' + id;
  return destino;
}

// Guarda la respuesta en la misma fila de la pregunta.
app.post('/entrenador/consultas', async (req, res) => {
  const idConsulta = Number(req.body.id_consulta);
  const respuesta = String(req.body.respuesta || '').trim();
  const idPracticante = req.body.id_practicante;
  if (respuesta === '' || respuesta.length > 255) {
    res.redirect(303, menuEntrenador('falta', idPracticante, req.body.id_administrador));
    return;
  }
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  if (idEntrenador === null || !Number.isInteger(idConsulta) || idConsulta <= 0) {
    res.redirect(303, menuEntrenador('ajena', idPracticante, req.body.id_administrador));
    return;
  }
  try {
    const [resultado] = await base.query(
      'UPDATE CONSULTA SET respuesta = ?, fecha = NOW() WHERE id_consulta = ? AND id_entrenador = ?',
      [respuesta, idConsulta, idEntrenador]
    );
    if (resultado.affectedRows === 0) {
      res.redirect(303, menuEntrenador('ajena', idPracticante, req.body.id_administrador));
      return;
    }
    res.redirect(303, menuEntrenador('guardada', idPracticante, req.body.id_administrador));
  } catch (error) {
    res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
  }
});

// Borra las consultas y los mensajes con más de siete días. Corre al abrir el inicio.
async function borrarConsultasVencidas() {
  await base.query('DELETE FROM CONSULTA WHERE fecha < DATE_SUB(NOW(), INTERVAL 7 DAY)');
  await base.query('DELETE FROM MENSAJE WHERE fecha < DATE_SUB(NOW(), INTERVAL 7 DAY)');
}

// Suelta el horario fijo si la ficha está inactiva o si este mes no tiene un cobro.
async function soltarHorariosFijos() {
  await cerrarRutinasDelDia();
  await base.query(
    'UPDATE SOLICITUD s JOIN PRACTICANTE p ON p.id_practicante = s.id_practicante ' +
    'SET s.estado = \'rechazada\' WHERE s.estado = \'aceptada\' AND (' +
    'p.estado = \'inactivo\' OR NOT EXISTS (' +
    'SELECT 1 FROM MOVIMIENTO m WHERE m.id_practicante = p.id_practicante AND m.tipo = \'cobro\' ' +
    'AND m.fecha >= DATE_FORMAT(CURDATE(), \'%Y-%m-01\') ' +
    'AND m.fecha < DATE_ADD(DATE_FORMAT(CURDATE(), \'%Y-%m-01\'), INTERVAL 1 MONTH)))'
  );
}

// Quién está en esa hora hoy: el horario fijo, menos quien lo cambió, más quien lo recupera.
function presentesHoy(aceptados, recuperaciones, idTurno) {
  const seVan = new Set(
    recuperaciones.filter((fila) => fila.id_turno === idTurno).map((fila) => fila.id_practicante)
  );
  const quedan = aceptados.filter((fila) => fila.id_turno === idTurno && !seVan.has(fila.id_practicante));
  const llegan = recuperaciones.filter((fila) => fila.id_turno_recuperacion === idTurno);
  return quedan.map((fila) => fila.nombre).concat(llegan.map((fila) => fila.nombre));
}

// Arma la lista del día en que alguien cambió la hora. El horario fijo no se lista acá.
function tablaRecuperaciones(filas) {
  if (filas.length === 0) return '';
  let cuerpo = '';
  for (const fila of filas) {
    cuerpo +=
      '<tr><td>' + texto(fila.nombre) + '</td><td>' + texto(fila.desde) + '</td><td>' + texto(fila.hasta) + '</td>' +
      '<td>' + texto(fila.motivo) + '</td></tr>';
  }
  return '<h2>Recuperaciones de hoy</h2>' +
    '<table><thead><tr><th>Practicante</th><th>De</th><th>A</th><th>Motivo</th></tr></thead><tbody>' +
    cuerpo + '</tbody></table>';
}

// Día de hoy, con el mismo nombre que guarda TURNO.dia.
function diaDeHoy() {
  return ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'][new Date().getDay()];
}

// Lunes de esta semana, como fecha de MySQL.
function lunesDeEstaSemana() {
  const hoy = new Date();
  const resta = hoy.getDay() === 0 ? 6 : hoy.getDay() - 1;
  const lunes = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - resta);
  const mes = String(lunes.getMonth() + 1).padStart(2, '0');
  const dia = String(lunes.getDate()).padStart(2, '0');
  return lunes.getFullYear() + '-' + mes + '-' + dia;
}

// Al terminar la última hora de hoy, anota los ejercicios y saca las rutinas.
// Si hoy no es el día del turno, la asignación sigue hasta ese día.
async function cerrarRutinasDelDia() {
  const minutos = new Date().getHours() * 60 + new Date().getMinutes();
  const [personas] = await base.query('SELECT DISTINCT id_practicante FROM ASIGNACION');
  for (const persona of personas) {
    const [turnos] = await base.query(
      'SELECT TIME_FORMAT(COALESCE((' +
      'SELECT tr.hora FROM RECUPERACION r JOIN TURNO tr ON tr.id_turno = r.id_turno_recuperacion ' +
      'WHERE r.id_practicante = s.id_practicante AND r.id_turno = s.id_turno AND r.fecha = CURDATE()' +
      '), t.hora), \'%H:%i\') AS hora FROM SOLICITUD s JOIN TURNO t ON t.id_turno = s.id_turno ' +
      'WHERE s.id_practicante = ? AND s.estado = \'aceptada\' AND t.dia = ?',
      [persona.id_practicante, diaDeHoy()]
    );
    if (turnos.length === 0) continue;
    let ultima = -1;
    for (const fila of turnos) {
      const minuto = minutosHora(fila.hora);
      if (minuto !== null && minuto > ultima) ultima = minuto;
    }
    if (ultima < 0 || minutos < ultima + 60) continue;
    await anotarRutinaDelDia(persona.id_practicante);
  }
}

// Copia los ejercicios de hoy y saca la asignación. Si hoy ya quedó anotado, no la toca.
async function anotarRutinaDelDia(idPracticante) {
  const conexion = await base.getConnection();
  try {
    await conexion.beginTransaction();
    const [ya] = await conexion.query(
      'SELECT 1 FROM REGISTRO WHERE id_practicante = ? AND fecha = CURDATE() LIMIT 1 FOR UPDATE',
      [idPracticante]
    );
    if (ya.length > 0) {
      await conexion.rollback();
      return;
    }
    const [ejercicios] = await conexion.query(
      'SELECT r.nombre AS rutina, e.nombre AS ejercicio, re.orden, re.series, re.repeticiones ' +
      'FROM ASIGNACION a JOIN RUTINA r ON r.id_rutina = a.id_rutina ' +
      'JOIN RUTINA_EJERCICIO re ON re.id_rutina = r.id_rutina ' +
      'JOIN EJERCICIO e ON e.id_ejercicio = re.id_ejercicio ' +
      'WHERE a.id_practicante = ? ORDER BY r.nombre, re.orden FOR UPDATE',
      [idPracticante]
    );
    for (const fila of ejercicios) {
      await conexion.query(
        'INSERT INTO REGISTRO (id_practicante, fecha, rutina, ejercicio, orden, series, repeticiones) VALUES (?, CURDATE(), ?, ?, ?, ?, ?)',
        [idPracticante, fila.rutina, fila.ejercicio, fila.orden, fila.series, fila.repeticiones]
      );
    }
    await conexion.query('DELETE FROM ASIGNACION WHERE id_practicante = ?', [idPracticante]);
    await conexion.commit();
  } catch (error) {
    await conexion.rollback();
    throw error;
  } finally {
    conexion.release();
  }
}

// Arma lo entrenado en esta semana, agrupado por día y rutina.
function htmlSemanaEntrenada(filas) {
  if (filas.length === 0) return '<p>Esta semana no hay ejercicios anotados.</p>';
  const nombres = ['', 'domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
  let html = '';
  let clave = '';
  for (const fila of filas) {
    const titulo = nombres[fila.dia_num] + ' ' + fila.fecha + '. ' + fila.rutina;
    if (titulo !== clave) {
      if (clave !== '') html += '</tbody></table>';
      clave = titulo;
      html += '<h3>' + texto(titulo) + '</h3>' +
        '<table><thead><tr><th>Orden</th><th>Ejercicio</th><th>Series</th><th>Repeticiones</th></tr></thead><tbody>';
    }
    html += '<tr><td>' + fila.orden + '</td><td>' + iconoEjercicio(fila.ejercicio) + texto(fila.ejercicio) + '</td>' +
      '<td>' + fila.series + '</td><td>' + fila.repeticiones + '</td></tr>';
  }
  return html + '</tbody></table>';
}

async function semanaEntrenada(idPracticante) {
  const lunes = lunesDeEstaSemana();
  const [filas] = await base.query(
    'SELECT DAYOFWEEK(fecha) AS dia_num, DATE_FORMAT(fecha, \'%e/%c\') AS fecha, rutina, ejercicio, orden, series, repeticiones ' +
    'FROM REGISTRO WHERE id_practicante = ? AND fecha >= ? AND fecha < DATE_ADD(?, INTERVAL 7 DAY) ' +
    'ORDER BY fecha, rutina, orden',
    [idPracticante, lunes, lunes]
  );
  return htmlSemanaEntrenada(filas);
}

// Deja un monto con dos decimales.
function pesos(valor) {
  return (Math.round(Number(valor) * 100) / 100).toFixed(2);
}

// Arma el inicio del administrador. La cuota sale de un cobro en el mes, igual que la ficha.
// La conversación es solo con el entrenador elegido. La consulta del practicante no se lee acá.
async function paginaMenuAdministrador(req, res, aviso, chat) {
  await borrarConsultasVencidas();
  await soltarHorariosFijos();
  const dia = diaDeHoy();
  const corte = "m.fecha >= DATE_FORMAT(CURDATE(), '%Y-%m-01') AND m.fecha < DATE_ADD(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 1 MONTH)";
  const [deben] = await base.query(
    'SELECT u.nombre, p.estado FROM PRACTICANTE p JOIN USUARIO u ON u.id_usuario = p.id_usuario ' +
    'WHERE NOT EXISTS (SELECT 1 FROM MOVIMIENTO m WHERE m.id_practicante = p.id_practicante AND m.tipo = \'cobro\' AND ' + corte + ') ' +
    'ORDER BY u.nombre'
  );
  const [alDia] = await base.query(
    'SELECT COUNT(*) AS n FROM PRACTICANTE p WHERE EXISTS ' +
    '(SELECT 1 FROM MOVIMIENTO m WHERE m.id_practicante = p.id_practicante AND m.tipo = \'cobro\' AND ' + corte + ')'
  );
  const [mes] = await base.query(
    'SELECT COALESCE(SUM(CASE WHEN tipo = ? THEN monto ELSE 0 END), 0) AS cobros, ' +
    'COALESCE(SUM(CASE WHEN tipo = ? THEN monto ELSE 0 END), 0) AS pagos FROM MOVIMIENTO ' +
    "WHERE fecha >= DATE_FORMAT(CURDATE(), '%Y-%m-01') AND fecha < DATE_ADD(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 1 MONTH)",
    ['cobro', 'pago']
  );
  const [turnos] = await base.query(
    'SELECT t.id_turno, u.nombre AS entrenador, TIME_FORMAT(t.hora, \'%H:%i\') AS hora, t.tipo, t.cupo, ' +
    '(SELECT COUNT(*) FROM SOLICITUD s WHERE s.id_turno = t.id_turno AND s.estado = \'aceptada\') AS aceptadas ' +
    'FROM TURNO t JOIN ENTRENADOR e ON e.id_entrenador = t.id_entrenador JOIN USUARIO u ON u.id_usuario = e.id_usuario ' +
    'WHERE t.dia = ? ORDER BY t.hora, u.nombre',
    [dia]
  );
  const [aceptados] = await base.query(
    'SELECT s.id_turno, s.id_practicante, u.nombre FROM SOLICITUD s JOIN TURNO t ON t.id_turno = s.id_turno ' +
    'JOIN PRACTICANTE p ON p.id_practicante = s.id_practicante JOIN USUARIO u ON u.id_usuario = p.id_usuario ' +
    'WHERE t.dia = ? AND s.estado = \'aceptada\' ORDER BY u.nombre',
    [dia]
  );
  const [recuperaciones] = await base.query(
    'SELECT r.id_practicante, r.id_turno, r.id_turno_recuperacion, u.nombre, ' +
    'TIME_FORMAT(tf.hora, \'%H:%i\') AS desde, TIME_FORMAT(tr.hora, \'%H:%i\') AS hasta, r.motivo ' +
    'FROM RECUPERACION r JOIN PRACTICANTE p ON p.id_practicante = r.id_practicante ' +
    'JOIN USUARIO u ON u.id_usuario = p.id_usuario JOIN TURNO tf ON tf.id_turno = r.id_turno ' +
    'JOIN TURNO tr ON tr.id_turno = r.id_turno_recuperacion WHERE r.fecha = CURDATE() ORDER BY tr.hora, u.nombre'
  );
  const [pendientes] = await base.query('SELECT COUNT(*) AS n FROM SOLICITUD WHERE estado = \'pendiente\'');
  const [sinRespuesta] = await base.query('SELECT COUNT(*) AS n FROM CONSULTA WHERE respuesta IS NULL OR respuesta = \'\'');
  const cobros = Number(mes[0].cobros);
  const pagos = Number(mes[0].pagos);
  const resta = (Math.round(cobros * 100) - Math.round(pagos * 100)) / 100;
  let filasDeben = '';
  for (const fila of deben) {
    filasDeben += '<tr><td>' + texto(fila.nombre) + '</td><td>' + texto(fila.estado) + '</td></tr>';
  }
  if (deben.length === 0) filasDeben = '<tr><td colspan="2">Nadie debe la cuota de este mes.</td></tr>';
  let filasHoy = '';
  for (const fila of turnos) {
    const nombres = presentesHoy(aceptados, recuperaciones, fila.id_turno).map((nombre) => texto(nombre)).join(', ');
    const lugares = fila.cupo - presentesHoy(aceptados, recuperaciones, fila.id_turno).length;
    filasHoy +=
      '<tr><td>' + texto(fila.hora) + '</td><td>' + texto(fila.entrenador) + '</td><td>' + texto(fila.tipo) + '</td>' +
      '<td>' + (nombres || 'Sin practicantes aceptados') + '</td><td>' + (lugares < 0 ? 0 : lugares) + '</td></tr>';
  }
  if (turnos.length === 0) filasHoy = '<tr><td colspan="5">Hoy no hay turnos.</td></tr>';
  const [entrenadores] = await base.query(
    'SELECT e.id_entrenador, u.nombre FROM ENTRENADOR e JOIN USUARIO u ON u.id_usuario = e.id_usuario ORDER BY u.nombre'
  );
  const abierto = entrenadores.some((fila) => fila.id_entrenador === chat) ? chat : 0;
  let lista = '<p>No hay entrenadores.</p>';
  if (entrenadores.length > 0) {
    lista = '<nav class="chats">';
    for (const fila of entrenadores) {
      const actual = fila.id_entrenador === abierto ? ' aria-current="page"' : '';
      lista += '<a href="/administrador/menu.html?chat=' + fila.id_entrenador + '"' + actual + '>' + texto(fila.nombre) + '</a>';
    }
    lista += '</nav>';
  }
  let charla = '';
  if (abierto > 0) {
    const [mensajes] = await base.query(
      'SELECT m.id_mensaje, m.texto, ua.nombre AS autor FROM MENSAJE m ' +
      'JOIN USUARIO ua ON ua.id_usuario = m.id_autor ' +
      'WHERE m.id_administrador = ? AND m.id_entrenador = ? ORDER BY m.fecha ASC, m.id_mensaje ASC',
      [req.session.id_usuario, abierto]
    );
    for (const fila of mensajes) {
      charla +=
        '<div class="charla"><div class="mensaje"><p class="quien">' + texto(fila.autor) + '</p><p>' + texto(fila.texto) + '</p>' +
        '<div class="acciones"><form method="post" action="/administrador/mensaje/borrar">' +
        '<input type="hidden" name="id_mensaje" value="' + fila.id_mensaje + '">' +
        '<input type="hidden" name="id_entrenador" value="' + abierto + '">' +
        '<button class="borrar" type="submit">Borrar</button></form></div></div></div>';
    }
    if (mensajes.length === 0) charla = '<p>No hay mensajes con este entrenador.</p>';
    charla +=
      '<form method="post" action="/administrador/mensaje">' +
      '<input type="hidden" name="id_entrenador" value="' + abierto + '">' +
      '<p><label for="texto">Mensaje</label>' +
      '<input id="texto" name="texto" type="text" maxlength="255" required></p>' +
      '<div class="acciones"><button type="submit">Enviar</button></div></form>';
  } else if (entrenadores.length > 0) {
    charla = '<p>Elegí un entrenador para abrir la conversación.</p>';
  }
  const contenido =
    '<h1>Inicio</h1>' +
    '<div class="cifras">' +
    '<div class="cifra"><strong>' + deben.length + '</strong><span>deben la cuota</span></div>' +
    '<div class="cifra"><strong>' + alDia[0].n + '</strong><span>con la cuota al día</span></div>' +
    '<div class="cifra"><strong>' + pesos(resta) + '</strong><span>resultado del mes</span></div>' +
    '<div class="cifra"><strong>' + pendientes[0].n + '</strong><span>pedidos pendientes</span></div>' +
    '<div class="cifra"><strong>' + sinRespuesta[0].n + '</strong><span>consultas sin respuesta</span></div>' +
    '</div>' +
    '<h2>Deben la cuota</h2>' +
    '<p>Son los practicantes sin un cobro en el mes que va.</p>' +
    '<table><thead><tr><th>Nombre</th><th>Estado</th></tr></thead><tbody>' + filasDeben + '</tbody></table>' +
    '<h2>Clases de hoy</h2>' +
    '<p>Día: ' + texto(dia) + '.</p>' +
    '<table><thead><tr><th>Hora</th><th>Entrenador</th><th>Tipo</th><th>Aceptados</th><th>Lugares</th></tr></thead><tbody>' + filasHoy + '</tbody></table>' +
    tablaRecuperaciones(recuperaciones) +
    '<h2>Mes</h2>' +
    '<p>Cobros ' + pesos(cobros) + '. Pagos ' + pesos(pagos) + '. Resultado ' + pesos(resta) + (resta > 0 ? '. El período cierra en positivo.' : '') + '</p>' +
    '<h2>Conversación</h2>' +
    '<p id="aviso">' + texto(aviso) + '</p>' +
    '<p>Dura una semana.</p>' +
    lista +
    charla;
  const pagina = fs.readFileSync(path.join(paginas, 'administrador', 'menu.html'), 'utf8');
  res.send(pagina.replace('<main id="tablero"></main>', '<main id="tablero">' + contenido + '</main>'));
}

// Arma el inicio del entrenador de la sesión. La respuesta se abre eligiendo al practicante.
// La conversación con el administrador es otra: no muestra la consulta del practicante.
async function paginaMenuEntrenador(req, res, aviso, chat, con) {
  await borrarConsultasVencidas();
  await soltarHorariosFijos();
  const dia = diaDeHoy();
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  let contenido = '<h1>Inicio</h1><p>Esta sesión no tiene entrenador.</p>';
  if (idEntrenador !== null) {
    const [turnos] = await base.query(
      'SELECT t.id_turno, TIME_FORMAT(t.hora, \'%H:%i\') AS hora, t.tipo, t.cupo, ' +
      '(SELECT COUNT(*) FROM SOLICITUD s WHERE s.id_turno = t.id_turno AND s.estado = \'aceptada\') AS aceptadas ' +
      'FROM TURNO t WHERE t.id_entrenador = ? AND t.dia = ? ORDER BY t.hora',
      [idEntrenador, dia]
    );
    const [aceptados] = await base.query(
      'SELECT s.id_turno, s.id_practicante, u.nombre FROM SOLICITUD s JOIN TURNO t ON t.id_turno = s.id_turno ' +
      'JOIN PRACTICANTE p ON p.id_practicante = s.id_practicante JOIN USUARIO u ON u.id_usuario = p.id_usuario ' +
      'WHERE t.id_entrenador = ? AND t.dia = ? AND s.estado = \'aceptada\' ORDER BY t.hora, u.nombre',
      [idEntrenador, dia]
    );
    const [recuperaciones] = await base.query(
      'SELECT r.id_practicante, r.id_turno, r.id_turno_recuperacion, u.nombre, ' +
      'TIME_FORMAT(tf.hora, \'%H:%i\') AS desde, TIME_FORMAT(tr.hora, \'%H:%i\') AS hasta, r.motivo ' +
      'FROM RECUPERACION r JOIN PRACTICANTE p ON p.id_practicante = r.id_practicante ' +
      'JOIN USUARIO u ON u.id_usuario = p.id_usuario JOIN TURNO tf ON tf.id_turno = r.id_turno ' +
      'JOIN TURNO tr ON tr.id_turno = r.id_turno_recuperacion ' +
      'WHERE r.fecha = CURDATE() AND tf.id_entrenador = ? ORDER BY tr.hora, u.nombre',
      [idEntrenador]
    );
    const [pedidos] = await base.query(
      'SELECT u.nombre, t.dia, TIME_FORMAT(t.hora, \'%H:%i\') AS hora FROM SOLICITUD s ' +
      'JOIN TURNO t ON t.id_turno = s.id_turno JOIN PRACTICANTE p ON p.id_practicante = s.id_practicante ' +
      'JOIN USUARIO u ON u.id_usuario = p.id_usuario WHERE t.id_entrenador = ? AND s.estado = \'pendiente\' ' +
      'ORDER BY FIELD(t.dia, \'lunes\', \'martes\', \'miercoles\', \'jueves\', \'viernes\', \'sabado\', \'domingo\'), t.hora, u.nombre',
      [idEntrenador]
    );
    const [consultas] = await base.query(
      'SELECT c.id_consulta, c.id_practicante, u.nombre, c.pregunta, c.respuesta FROM CONSULTA c ' +
      'JOIN PRACTICANTE p ON p.id_practicante = c.id_practicante JOIN USUARIO u ON u.id_usuario = p.id_usuario ' +
      'WHERE c.id_entrenador = ? ORDER BY c.fecha ASC, c.id_consulta ASC',
      [idEntrenador]
    );
    const [aCargo] = await base.query(
      'SELECT COUNT(*) AS n FROM PRACTICANTE WHERE id_entrenador = ?',
      [idEntrenador]
    );
    const [deben] = await base.query(
      'SELECT u.nombre FROM PRACTICANTE p JOIN USUARIO u ON u.id_usuario = p.id_usuario ' +
      'WHERE p.id_entrenador = ? AND NOT EXISTS (SELECT 1 FROM MOVIMIENTO m WHERE m.id_practicante = p.id_practicante ' +
      'AND m.tipo = \'cobro\' AND m.fecha >= DATE_FORMAT(CURDATE(), \'%Y-%m-01\') ' +
      'AND m.fecha < DATE_ADD(DATE_FORMAT(CURDATE(), \'%Y-%m-01\'), INTERVAL 1 MONTH)) ORDER BY u.nombre',
      [idEntrenador]
    );
    let filasHoy = '';
    for (const fila of turnos) {
      const gente = presentesHoy(aceptados, recuperaciones, fila.id_turno);
      const nombres = gente.map((nombre) => texto(nombre)).join(', ');
      const lugares = fila.cupo - gente.length;
      filasHoy +=
        '<tr><td>' + texto(fila.hora) + '</td><td>' + texto(fila.tipo) + '</td>' +
        '<td>' + (nombres || 'Sin practicantes aceptados') + '</td><td>' + (lugares < 0 ? 0 : lugares) + '</td></tr>';
    }
    if (turnos.length === 0) filasHoy = '<tr><td colspan="4">Hoy no hay clases.</td></tr>';
    let filasPedidos = '';
    for (const fila of pedidos) {
      filasPedidos += '<tr><td>' + texto(fila.nombre) + '</td><td>' + texto(fila.dia) + ' ' + texto(fila.hora) + '</td></tr>';
    }
    if (pedidos.length === 0) filasPedidos = '<tr><td colspan="2">No hay pedidos pendientes.</td></tr>';
    const sinRespuesta = consultas.filter((fila) => !fila.respuesta).length;
    const personas = [];
    for (const fila of consultas) {
      if (!personas.some((persona) => persona.id === fila.id_practicante)) {
        personas.push({ id: fila.id_practicante, nombre: fila.nombre });
      }
    }
    personas.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    const [admins] = await base.query(
      "SELECT id_usuario, nombre FROM USUARIO WHERE rol = 'administrador' ORDER BY nombre"
    );
    const abiertas = consultas.filter((fila) => fila.id_practicante === chat);
    const chatAbierto = abiertas.length > 0 ? chat : 0;
    const conAbierto = admins.some((fila) => fila.id_usuario === con) ? con : 0;
    let lista = '<p>No hay consultas.</p>';
    if (personas.length > 0) {
      lista = '<nav class="chats">';
      for (const persona of personas) {
        const actual = persona.id === chatAbierto ? ' aria-current="page"' : '';
        lista += '<a href="' + enlaceEntrenador(persona.id, conAbierto) + '"' + actual + '>' + texto(persona.nombre) + '</a>';
      }
      lista += '</nav>';
    }
    let charla = '';
    if (abiertas.length > 0) {
      for (const fila of abiertas) {
        const valor = texto(fila.respuesta || '').replace(/"/g, '&quot;');
        charla +=
          '<div class="charla">' +
          '<div class="mensaje"><p class="quien">' + texto(fila.nombre) + '</p><p>' + texto(fila.pregunta) + '</p></div>' +
          '<div class="mensaje respuesta"><p class="quien">Respuesta</p>' +
          '<form id="respuesta-' + fila.id_consulta + '" method="post" action="/entrenador/consultas">' +
          '<input type="hidden" name="id_consulta" value="' + fila.id_consulta + '">' +
          '<input type="hidden" name="id_practicante" value="' + fila.id_practicante + '">' +
          '<input type="hidden" name="id_administrador" value="' + conAbierto + '">' +
          '<input name="respuesta" maxlength="255" value="' + valor + '"></form>' +
          '<div class="acciones">' +
          '<button type="submit" form="respuesta-' + fila.id_consulta + '">Enviar</button>' +
          '<form method="post" action="/entrenador/consultas/borrar">' +
          '<input type="hidden" name="id_consulta" value="' + fila.id_consulta + '">' +
          '<input type="hidden" name="id_practicante" value="' + fila.id_practicante + '">' +
          '<input type="hidden" name="id_administrador" value="' + conAbierto + '">' +
          '<button class="borrar" type="submit">Borrar</button></form></div></div></div>';
      }
    } else if (personas.length > 0) {
      charla = '<p>Elegí un practicante para abrir su consulta.</p>';
    }
    let listaAdmin = '<p>No hay administradores.</p>';
    if (admins.length > 0) {
      listaAdmin = '<nav class="chats">';
      for (const admin of admins) {
        const actual = admin.id_usuario === conAbierto ? ' aria-current="page"' : '';
        listaAdmin += '<a href="' + enlaceEntrenador(chatAbierto, admin.id_usuario) + '"' + actual + '>' + texto(admin.nombre) + '</a>';
      }
      listaAdmin += '</nav>';
    }
    let charlaAdmin = '';
    if (conAbierto > 0) {
      const [mensajes] = await base.query(
        'SELECT m.id_mensaje, m.texto, ua.nombre AS autor FROM MENSAJE m ' +
        'JOIN USUARIO ua ON ua.id_usuario = m.id_autor ' +
        'WHERE m.id_administrador = ? AND m.id_entrenador = ? ORDER BY m.fecha ASC, m.id_mensaje ASC',
        [conAbierto, idEntrenador]
      );
      for (const fila of mensajes) {
        charlaAdmin +=
          '<div class="charla"><div class="mensaje"><p class="quien">' + texto(fila.autor) + '</p><p>' + texto(fila.texto) + '</p>' +
          '<div class="acciones"><form method="post" action="/entrenador/mensaje/borrar">' +
          '<input type="hidden" name="id_mensaje" value="' + fila.id_mensaje + '">' +
          '<input type="hidden" name="id_administrador" value="' + conAbierto + '">' +
          '<input type="hidden" name="id_practicante" value="' + chatAbierto + '">' +
          '<button class="borrar" type="submit">Borrar</button></form></div></div></div>';
      }
      if (mensajes.length === 0) charlaAdmin = '<p>No hay mensajes con este administrador.</p>';
      charlaAdmin +=
        '<form method="post" action="/entrenador/mensaje">' +
        '<input type="hidden" name="id_administrador" value="' + conAbierto + '">' +
        '<input type="hidden" name="id_practicante" value="' + chatAbierto + '">' +
        '<p><label for="texto">Mensaje</label>' +
        '<input id="texto" name="texto" type="text" maxlength="255" required></p>' +
        '<div class="acciones"><button type="submit">Enviar</button></div></form>';
    } else if (admins.length > 0) {
      charlaAdmin = '<p>Elegí un administrador para abrir la conversación.</p>';
    }
    let filasDeben = '';
    for (const fila of deben) filasDeben += '<tr><td>' + texto(fila.nombre) + '</td></tr>';
    if (deben.length === 0) filasDeben = '<tr><td>Nadie de este entrenador debe la cuota de este mes.</td></tr>';
    contenido =
      '<h1>Inicio</h1>' +
      '<div class="cifras">' +
      '<div class="cifra"><strong>' + turnos.length + '</strong><span>clases hoy</span></div>' +
      '<div class="cifra"><strong>' + aceptados.length + '</strong><span>practicantes hoy</span></div>' +
      '<div class="cifra"><strong>' + pedidos.length + '</strong><span>pedidos pendientes</span></div>' +
      '<div class="cifra"><strong>' + sinRespuesta + '</strong><span>consultas sin respuesta</span></div>' +
      '<div class="cifra"><strong>' + aCargo[0].n + '</strong><span>a cargo</span></div>' +
      '</div>' +
      '<h2>Clases de hoy</h2>' +
      '<p>Día: ' + texto(dia) + '.</p>' +
      '<table><thead><tr><th>Hora</th><th>Tipo</th><th>Aceptados</th><th>Lugares</th></tr></thead><tbody>' + filasHoy + '</tbody></table>' +
      tablaRecuperaciones(recuperaciones) +
      '<h2>Pedidos pendientes</h2>' +
      '<table><thead><tr><th>Practicante</th><th>Turno</th></tr></thead><tbody>' + filasPedidos + '</tbody></table>' +
      '<h2>Consultas</h2>' +
      '<p id="aviso">' + texto(aviso) + '</p>' +
      '<p>Elegí al practicante. La respuesta va debajo de su pregunta y dura una semana.</p>' +
      lista +
      charla +
      '<h2>Conversación con el administrador</h2>' +
      '<p>Dura una semana.</p>' +
      listaAdmin +
      charlaAdmin +
      '<h2>Deben la cuota</h2>' +
      '<table><thead><tr><th>Nombre</th></tr></thead><tbody>' + filasDeben + '</tbody></table>';
  }
  const pagina = fs.readFileSync(path.join(paginas, 'entrenador', 'menu.html'), 'utf8');
  res.send(pagina.replace('<main id="tablero"></main>', '<main id="tablero">' + contenido + '</main>'));
}

// Arma el inicio del practicante de la sesión.
// No calcula calorías: la base no guarda el ejercicio hecho ni el gasto.
// La pregunta se escribe y se envía en este mismo inicio.
async function paginaMenuPracticante(req, res, aviso) {
  await borrarConsultasVencidas();
  await soltarHorariosFijos();
  const dia = diaDeHoy();
  const [persona] = await base.query(
    'SELECT p.id_practicante, up.nombre AS practicante, ue.nombre AS entrenador, EXISTS (SELECT 1 FROM MOVIMIENTO m WHERE m.id_practicante = p.id_practicante ' +
    'AND m.tipo = \'cobro\' AND m.fecha >= DATE_FORMAT(CURDATE(), \'%Y-%m-01\') ' +
    'AND m.fecha < DATE_ADD(DATE_FORMAT(CURDATE(), \'%Y-%m-01\'), INTERVAL 1 MONTH)) AS cuota_al_dia, ' +
    'COALESCE((SELECT m.monto FROM MOVIMIENTO m WHERE m.id_practicante = p.id_practicante AND m.tipo = \'cobro\' ' +
    'ORDER BY m.fecha DESC, m.id_movimiento DESC LIMIT 1), 0) AS adeudado ' +
    'FROM PRACTICANTE p JOIN USUARIO up ON up.id_usuario = p.id_usuario ' +
    'JOIN ENTRENADOR e ON e.id_entrenador = p.id_entrenador ' +
    'JOIN USUARIO ue ON ue.id_usuario = e.id_usuario WHERE p.id_usuario = ?',
    [req.session.id_usuario]
  );
  let contenido = '<h1>Inicio</h1><p>Esta sesión no tiene practicante.</p>';
  if (persona.length > 0) {
    const [turnos] = await base.query(
      'SELECT t.id_turno, t.dia, TIME_FORMAT(t.hora, \'%H:%i\') AS hora, t.tipo, u.nombre AS entrenador FROM SOLICITUD s ' +
      'JOIN TURNO t ON t.id_turno = s.id_turno JOIN ENTRENADOR e ON e.id_entrenador = t.id_entrenador ' +
      'JOIN USUARIO u ON u.id_usuario = e.id_usuario JOIN PRACTICANTE p ON p.id_practicante = s.id_practicante ' +
      'WHERE p.id_usuario = ? AND s.estado = \'aceptada\' ' +
      'ORDER BY FIELD(t.dia, \'lunes\', \'martes\', \'miercoles\', \'jueves\', \'viernes\', \'sabado\', \'domingo\'), t.hora',
      [req.session.id_usuario]
    );
    const [cambios] = await base.query(
      'SELECT r.id_turno, TIME_FORMAT(tr.hora, \'%H:%i\') AS hora, tr.tipo, u.nombre AS entrenador FROM RECUPERACION r ' +
      'JOIN TURNO tr ON tr.id_turno = r.id_turno_recuperacion ' +
      'JOIN ENTRENADOR e ON e.id_entrenador = tr.id_entrenador JOIN USUARIO u ON u.id_usuario = e.id_usuario ' +
      'JOIN PRACTICANTE p ON p.id_practicante = r.id_practicante ' +
      'WHERE p.id_usuario = ? AND r.fecha = CURDATE()',
      [req.session.id_usuario]
    );
    const [rutinas] = await base.query(
      'SELECT r.id_rutina, r.nombre, r.alimentacion, r.descanso_cuidado FROM ASIGNACION a ' +
      'JOIN RUTINA r ON r.id_rutina = a.id_rutina JOIN PRACTICANTE p ON p.id_practicante = a.id_practicante ' +
      'WHERE p.id_usuario = ? ORDER BY r.nombre, r.id_rutina',
      [req.session.id_usuario]
    );
    const [ejercicios] = await base.query(
      'SELECT re.id_rutina, re.orden, e.nombre AS ejercicio, re.series, re.repeticiones FROM ASIGNACION a ' +
      'JOIN PRACTICANTE p ON p.id_practicante = a.id_practicante JOIN RUTINA_EJERCICIO re ON re.id_rutina = a.id_rutina ' +
      'JOIN EJERCICIO e ON e.id_ejercicio = re.id_ejercicio WHERE p.id_usuario = ? ' +
      'ORDER BY re.id_rutina, re.orden, re.id_ejercicio',
      [req.session.id_usuario]
    );
    const [consultas] = await base.query(
      'SELECT c.id_consulta, c.pregunta, c.respuesta FROM CONSULTA c JOIN PRACTICANTE p ON p.id_practicante = c.id_practicante ' +
      'WHERE p.id_usuario = ? ORDER BY c.fecha ASC, c.id_consulta ASC',
      [req.session.id_usuario]
    );
    const hoy = turnos.filter((fila) => fila.dia === dia).map((fila) => {
      const cambio = cambios.find((item) => item.id_turno === fila.id_turno);
      return cambio ? { hora: cambio.hora, tipo: cambio.tipo, entrenador: cambio.entrenador } : fila;
    });
    let filasHoy = '';
    for (const fila of hoy) {
      filasHoy += '<tr><td>' + texto(fila.hora) + '</td><td>' + texto(fila.tipo) + '</td><td>' + texto(fila.entrenador) + '</td></tr>';
    }
    if (hoy.length === 0) filasHoy = '<tr><td colspan="3">Hoy no tenés un turno aceptado.</td></tr>';
    let filasSemana = '';
    for (const fila of turnos) {
      filasSemana +=
        '<tr><td>' + texto(fila.dia) + '</td><td>' + texto(fila.hora) + '</td><td>' + texto(fila.tipo) + '</td>' +
        '<td>' + texto(fila.entrenador) + '</td><td>' + (fila.dia === dia ? 'Hoy' : '') + '</td></tr>';
    }
    if (turnos.length === 0) filasSemana = '<tr><td colspan="5">No hay turnos aceptados.</td></tr>';
    let rutinaHtml = '';
    if (rutinas.length === 0) {
      rutinaHtml = '<p>No hay una rutina asignada.</p>';
    }
    for (const rutina of rutinas) {
      const lista = ejercicios.filter((fila) => fila.id_rutina === rutina.id_rutina);
      let filas = '';
      for (const ejercicio of lista) {
        filas += '<tr><td>' + ejercicio.orden + '</td><td>' + iconoEjercicio(ejercicio.ejercicio) + texto(ejercicio.ejercicio) + '</td><td>' + ejercicio.series + '</td><td>' + ejercicio.repeticiones + '</td></tr>';
      }
      if (lista.length === 0) filas = '<tr><td colspan="4">No hay ejercicios en esta rutina.</td></tr>';
      rutinaHtml +=
        '<h2>' + texto(rutina.nombre) + '</h2>' +
        '<table><thead><tr><th>Orden</th><th>Ejercicio</th><th>Series</th><th>Repeticiones</th></tr></thead><tbody>' + filas + '</tbody></table>' +
        consejosRutina(rutina.alimentacion, rutina.descanso_cuidado);
    }
    let charla = '';
    for (const fila of consultas) {
      charla +=
        '<div class="charla">' +
        '<div class="mensaje"><p class="quien">' + texto(persona[0].practicante) + '</p><p>' + texto(fila.pregunta) + '</p></div>' +
        '<div class="mensaje respuesta"><p class="quien">' + texto(persona[0].entrenador) + '</p><p>' +
        (fila.respuesta ? texto(fila.respuesta) : 'Pendiente de respuesta') + '</p>' +
        '<div class="acciones"><form method="post" action="/practicante/consulta/borrar">' +
        '<input type="hidden" name="id_consulta" value="' + fila.id_consulta + '">' +
        '<button class="borrar" type="submit">Borrar</button></form></div></div></div>';
    }
    if (consultas.length === 0) charla = '<p>No hay consultas.</p>';
    contenido =
      '<h1>Inicio</h1>' +
      '<div class="cifras">' +
      '<div class="cifra"><strong>' + pesos(persona[0].cuota_al_dia ? 0 : persona[0].adeudado) + '</strong><span>Debe</span></div>' +
      '<div class="cifra"><strong>' + hoy.length + '</strong><span>clases hoy</span></div>' +
      '<div class="cifra"><strong>' + turnos.length + '</strong><span>turnos aceptados</span></div>' +
      '<div class="cifra"><strong>' + ejercicios.length + '</strong><span>ejercicios de la rutina</span></div>' +
      '</div>' +
      '<p>Entrenador: ' + texto(persona[0].entrenador) + '.</p>' +
      '<h2>Hoy</h2>' +
      '<table><thead><tr><th>Hora</th><th>Tipo</th><th>Entrenador</th></tr></thead><tbody>' + filasHoy + '</tbody></table>' +
      '<h2>Semana</h2>' +
      '<table><thead><tr><th>Día</th><th>Hora</th><th>Tipo</th><th>Entrenador</th><th>Hoy</th></tr></thead><tbody>' + filasSemana + '</tbody></table>' +
      '<h2>Rutina asignada</h2>' +
      rutinaHtml +
      '<h2>Esta semana</h2>' +
      await semanaEntrenada(persona[0].id_practicante) +
      '<h2>Consulta</h2>' +
      '<p id="aviso">' + texto(aviso) + '</p>' +
      charla +
      '<form method="post" action="/practicante/consulta">' +
      '<p><label for="pregunta">Pregunta</label>' +
      '<input id="pregunta" name="pregunta" type="text" maxlength="255" required></p>' +
      '<div class="acciones"><button type="submit">Enviar</button></div></form>';
  }
  const pagina = fs.readFileSync(path.join(paginas, 'practicante', 'menu.html'), 'utf8');
  res.send(pagina.replace('<main id="tablero"></main>', '<main id="tablero">' + contenido + '</main>'));
}

// Guarda un mensaje del administrador para el entrenador elegido. No toca la consulta del practicante.
app.post('/administrador/mensaje', async (req, res) => {
  const idEntrenador = Number(req.body.id_entrenador);
  const textoMensaje = String(req.body.texto || '').trim();
  if (textoMensaje === '' || textoMensaje.length > 255) {
    res.redirect(303, menuAdministrador('vacio', idEntrenador));
    return;
  }
  if (!Number.isInteger(idEntrenador) || idEntrenador <= 0) {
    res.redirect(303, menuAdministrador('ajena', 0));
    return;
  }
  try {
    const [entrenador] = await base.query('SELECT id_entrenador FROM ENTRENADOR WHERE id_entrenador = ?', [idEntrenador]);
    if (entrenador.length === 0) {
      res.redirect(303, menuAdministrador('ajena', 0));
      return;
    }
    await base.query(
      'INSERT INTO MENSAJE (id_administrador, id_entrenador, id_autor, texto) VALUES (?, ?, ?, ?)',
      [req.session.id_usuario, idEntrenador, req.session.id_usuario, textoMensaje]
    );
    res.redirect(303, menuAdministrador('enviado', idEntrenador));
  } catch (error) {
    res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
  }
});

// Borra un mensaje de la conversación de este administrador con ese entrenador.
app.post('/administrador/mensaje/borrar', async (req, res) => {
  const idMensaje = Number(req.body.id_mensaje);
  const idEntrenador = Number(req.body.id_entrenador);
  if (!Number.isInteger(idMensaje) || idMensaje <= 0) {
    res.redirect(303, menuAdministrador('ajena', idEntrenador));
    return;
  }
  try {
    const [resultado] = await base.query(
      'DELETE FROM MENSAJE WHERE id_mensaje = ? AND id_administrador = ?',
      [idMensaje, req.session.id_usuario]
    );
    res.redirect(303, menuAdministrador(resultado.affectedRows === 0 ? 'ajena' : 'borrada', idEntrenador));
  } catch (error) {
    res.status(500).send('<p>No se pudo borrar. ' + texto(error.message) + '</p>');
  }
});

// Guarda un mensaje del entrenador para el administrador elegido. No toca la consulta del practicante.
app.post('/entrenador/mensaje', async (req, res) => {
  const idAdministrador = Number(req.body.id_administrador);
  const textoMensaje = String(req.body.texto || '').trim();
  const idPracticante = req.body.id_practicante;
  if (textoMensaje === '' || textoMensaje.length > 255) {
    res.redirect(303, menuEntrenador('vacio', idPracticante, idAdministrador));
    return;
  }
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  if (idEntrenador === null || !Number.isInteger(idAdministrador) || idAdministrador <= 0) {
    res.redirect(303, menuEntrenador('ajeno', idPracticante, idAdministrador));
    return;
  }
  try {
    const [admin] = await base.query(
      "SELECT id_usuario FROM USUARIO WHERE id_usuario = ? AND rol = 'administrador'",
      [idAdministrador]
    );
    if (admin.length === 0) {
      res.redirect(303, menuEntrenador('ajeno', idPracticante, 0));
      return;
    }
    await base.query(
      'INSERT INTO MENSAJE (id_administrador, id_entrenador, id_autor, texto) VALUES (?, ?, ?, ?)',
      [idAdministrador, idEntrenador, req.session.id_usuario, textoMensaje]
    );
    res.redirect(303, menuEntrenador('enviado', idPracticante, idAdministrador));
  } catch (error) {
    res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
  }
});

// Borra un mensaje de la conversación de este entrenador con ese administrador.
app.post('/entrenador/mensaje/borrar', async (req, res) => {
  const idMensaje = Number(req.body.id_mensaje);
  const idAdministrador = Number(req.body.id_administrador);
  const idPracticante = req.body.id_practicante;
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  if (idEntrenador === null || !Number.isInteger(idMensaje) || idMensaje <= 0) {
    res.redirect(303, menuEntrenador('ajeno', idPracticante, idAdministrador));
    return;
  }
  try {
    const [resultado] = await base.query(
      'DELETE FROM MENSAJE WHERE id_mensaje = ? AND id_entrenador = ?',
      [idMensaje, idEntrenador]
    );
    res.redirect(303, menuEntrenador(resultado.affectedRows === 0 ? 'ajeno' : 'quitado', idPracticante, idAdministrador));
  } catch (error) {
    res.status(500).send('<p>No se pudo borrar. ' + texto(error.message) + '</p>');
  }
});

// Borra una consulta de este entrenador.
app.post('/entrenador/consultas/borrar', async (req, res) => {
  const idConsulta = Number(req.body.id_consulta);
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  if (idEntrenador === null || !Number.isInteger(idConsulta) || idConsulta <= 0) {
    res.redirect(303, menuEntrenador('ajena', req.body.id_practicante, req.body.id_administrador));
    return;
  }
  try {
    const [resultado] = await base.query(
      'DELETE FROM CONSULTA WHERE id_consulta = ? AND id_entrenador = ?',
      [idConsulta, idEntrenador]
    );
    res.redirect(303, menuEntrenador(resultado.affectedRows === 0 ? 'ajena' : 'borrada', req.body.id_practicante, req.body.id_administrador));
  } catch (error) {
    res.status(500).send('<p>No se pudo borrar. ' + texto(error.message) + '</p>');
  }
});

// Borra una consulta del practicante de la sesión.
app.post('/practicante/consulta/borrar', async (req, res) => {
  const idConsulta = Number(req.body.id_consulta);
  if (!Number.isInteger(idConsulta) || idConsulta <= 0) {
    res.redirect(303, '/practicante/menu.html?aviso=ajena');
    return;
  }
  try {
    const [resultado] = await base.query(
      'DELETE c FROM CONSULTA c JOIN PRACTICANTE p ON p.id_practicante = c.id_practicante ' +
      'WHERE c.id_consulta = ? AND p.id_usuario = ?',
      [idConsulta, req.session.id_usuario]
    );
    res.redirect(303, '/practicante/menu.html?aviso=' + (resultado.affectedRows === 0 ? 'ajena' : 'borrada'));
  } catch (error) {
    res.status(500).send('<p>No se pudo borrar. ' + texto(error.message) + '</p>');
  }
});

app.listen(puerto, () => {
  console.log('Atlas publica las páginas en http://localhost:' + puerto);
});