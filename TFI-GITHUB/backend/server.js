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

// Abre el alta unificado. Las pantallas viejas vuelven acá.
app.get('/administrador/alta.html', async (req, res) => {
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
    res.status(500).send('<p>No se pudo leer la base. ' + texto(error.message) + '</p>');
  }
});

app.get('/administrador/alta-administrador.html', (req, res) => {
  res.redirect(303, '/administrador/alta.html?rol=administrador');
});

app.get('/administrador/alta-entrenador.html', (req, res) => {
  res.redirect(303, '/administrador/alta.html?rol=entrenador');
});

app.get('/administrador/alta-practicante.html', (req, res) => {
  res.redirect(303, '/administrador/alta.html?rol=practicante');
});

// Abre la caja: cobro, pago o resultado del mes.
app.get('/administrador/caja.html', async (req, res) => {
  try {
    const avisos = {
      guardado: 'Quedó guardado.',
      practicante: 'Elegí un practicante.',
      fecha: 'La fecha no es válida.',
      concepto: 'El concepto es obligatorio y llega hasta 160 caracteres.',
      metodo: 'Elegí un método.',
      monto: 'El monto tiene que ser mayor que 0.',
      falta: 'Ese practicante no está.',
      lista: 'No hay practicantes para elegir.',
      mes: 'El mes no es válido.'
    };
    const aviso = Object.hasOwn(avisos, req.query.aviso) ? avisos[req.query.aviso] : '';
    await paginaCaja(res, aviso, req.query.mes ? String(req.query.mes) : '');
  } catch (error) {
    res.status(500).send('<p>No se pudo leer la base. ' + texto(error.message) + '</p>');
  }
});

app.get('/administrador/cobro.html', (req, res) => {
  res.redirect(303, '/administrador/caja.html#cobro');
});

app.get('/administrador/pago.html', (req, res) => {
  res.redirect(303, '/administrador/caja.html#cobro');
});

app.get('/administrador/mes.html', (req, res) => {
  let destino = '/administrador/caja.html';
  if (req.query.mes) destino += '?mes=' + encodeURIComponent(String(req.query.mes));
  res.redirect(303, destino + '#mes');
});

// Abre las fichas con los datos de practicantes y entrenadores.
app.get('/administrador/fichas.html', async (req, res) => {
  try {
    const avisos = {
      baja: 'Quedó inactivo.',
      alta: 'Quedó activo.',
      sacado: 'Quedó sacado.',
      falta: 'Ese horario no está.',
      elegi: 'Elegí al menos una hora.'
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
  const destino = '/administrador/fichas.html?ver=practicantes&aviso=';
  if (!Number.isInteger(idPracticante) || idPracticante <= 0 || (estado !== 'activo' && estado !== 'inactivo')) {
    res.redirect(303, '/administrador/fichas.html?ver=practicantes');
    return;
  }
  try {
    const [resultado] = await base.query(
      'UPDATE PRACTICANTE SET estado = ? WHERE id_practicante = ?',
      [estado, idPracticante]
    );
    if (resultado.affectedRows === 0) {
      res.redirect(303, '/administrador/fichas.html?ver=practicantes');
      return;
    }
    await soltarHorariosFijos();
    res.redirect(303, destino + (estado === 'inactivo' ? 'baja' : 'alta'));
  } catch (error) {
    res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
  }
});

// Quita horas de la agenda de un entrenador. Pide confirmación.
app.post('/administrador/fichas/turno', async (req, res) => {
  const idEntrenador = Number(req.body.id_entrenador);
  const dia = diaPedido(req.body.dia);
  const horas = horasPedidas(req.body.sacar_hora);
  const baseDestino = '/administrador/fichas.html?ver=entrenadores&id_entrenador=' +
    encodeURIComponent(String(idEntrenador)) + '&dia=' + encodeURIComponent(dia);
  if (!Number.isInteger(idEntrenador) || idEntrenador <= 0 || !horas || horas.length === 0) {
    res.redirect(303, baseDestino + '&aviso=elegi');
    return;
  }
  if (req.body.confirmar !== 'si') {
    let consulta = baseDestino + '&sacar=1';
    for (const hora of horas) consulta += '&sacar_hora=' + encodeURIComponent(hora);
    res.redirect(303, consulta + '#confirmar-sacar');
    return;
  }
  try {
    const [entrenadores] = await base.query(
      'SELECT id_entrenador FROM ENTRENADOR WHERE id_entrenador = ?',
      [idEntrenador]
    );
    if (entrenadores.length === 0) {
      res.redirect(303, '/administrador/fichas.html?ver=entrenadores');
      return;
    }
    const sacados = await sacarTurnos(idEntrenador, dia, horas);
    res.redirect(303, baseDestino + '&aviso=' + (sacados === 0 ? 'falta' : 'sacado'));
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
      falta: 'Ese horario no está.',
      guardado: 'Quedó guardado.',
      parcial: 'Quedó guardado. Algunas horas ya estaban.',
      duplicado: 'Esas horas ya están en tu agenda.',
      elegi: 'Elegí al menos una hora.',
      invalido: 'Faltan día, horario, cupo o tipo.'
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
      baja_ok: 'Quedó la baja.',
      baja_no: 'La baja no se hizo. Sigue en la clase.',
      dada_baja: 'Quedó fuera de la clase.',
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
      pedidos: 'Quedaron pendientes.',
      parcial: 'Algunas horas quedaron pendientes.',
      elegi: 'Elegí un horario.',
      duplicado: 'Ya tenés una solicitud pendiente o aceptada para este turno.',
      ocupado: 'Esa hora ya la tenés.',
      invalido: 'El turno seleccionado no es válido.',
      sin_cuota: 'Falta la cuota de este mes.',
      inactivo: 'La ficha está inactiva.',
      recuperado: 'Quedó para hoy a esa hora.',
      sin_lugar: 'Ese horario ya no tiene lugar.',
      sin_tarde: 'No hay un horario más tarde.',
      ocupada: 'Esa hora ya la tenés.',
      ya_hoy: 'Ese horario de hoy ya fue cambiado.',
      baja_pedida: 'La baja quedó pedida.',
      baja_ya: 'Esa baja ya estaba pedida.',
      sin_aceptada: 'Ese turno no está aceptado.'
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

// Abre el inicio del administrador con la cuota, el mes, las clases y la conversación.
app.get('/administrador/menu.html', async (req, res) => {
  try {
    const avisos = {
      enviado: 'El mensaje quedó guardado.',
      vacio: 'Falta el mensaje.',
      ajena: 'Ese chat no está.',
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

// Abre el inicio del entrenador con las clases de hoy, los pedidos y la conversación.
app.get('/entrenador/menu.html', async (req, res) => {
  try {
    const avisos = {
      guardada: 'El mensaje quedó guardado.',
      falta: 'Falta el mensaje.',
      ajena: 'Ese chat no está.',
      borrada: 'El mensaje quedó borrado.',
      enviado: 'El mensaje quedó guardado.',
      vacio: 'Falta el mensaje.',
      ajeno: 'Ese chat no está.',
      quitado: 'El mensaje quedó borrado.'
    };
    const aviso = Object.hasOwn(avisos, req.query.aviso) ? avisos[req.query.aviso] : '';
    const pedido = Number(req.query.chat) || Number(req.query.con);
    const chat = Number.isInteger(pedido) && pedido > 0 ? pedido : 0;
    await paginaMenuEntrenador(req, res, aviso, chat);
  } catch (error) {
    res.status(500).send('<p>No se pudo leer la base. ' + texto(error.message) + '</p>');
  }
});

// Abre el inicio del practicante con la cuota, los turnos, la rutina y la conversación.
app.get('/practicante/menu.html', async (req, res) => {
  try {
    const avisos = {
      enviada: 'El mensaje quedó guardado.',
      invalida: 'El mensaje debe contener entre 1 y 255 caracteres.',
      sin_entrenador: 'No se encontró un entrenador asignado.',
      borrada: 'Quedó borrado.',
      ajena: 'Ese chat no está.',
      enviado: 'El mensaje quedó guardado.',
      vacio: 'Falta el mensaje.'
    };
    const aviso = Object.hasOwn(avisos, req.query.aviso) ? avisos[req.query.aviso] : '';
    const pedido = Number(req.query.chat);
    const chat = Number.isInteger(pedido) && pedido > 0 ? pedido : 0;
    await paginaMenuPracticante(req, res, aviso, chat);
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

// Arma el alta unificado con los entrenadores y el aviso.
async function paginaAlta(res, aviso, rolElegido) {
  const [entrenadores] = await base.query(
    'SELECT e.id_entrenador, u.nombre FROM ENTRENADOR e JOIN USUARIO u ON u.id_usuario = e.id_usuario ORDER BY u.nombre'
  );
  let opciones = '';
  for (const fila of entrenadores) {
    opciones += '<option value="' + fila.id_entrenador + '">' + texto(fila.nombre) + '</option>';
  }
  let pagina = fs.readFileSync(path.join(paginas, 'administrador', 'alta.html'), 'utf8');
  pagina = pagina.replace(
    '<option value="">Elegir entrenador</option>',
    '<option value="">Elegir entrenador</option>' + opciones
  );
  const rol = String(rolElegido || '');
  if (rol === 'administrador' || rol === 'entrenador' || rol === 'practicante') {
    pagina = pagina.replace(
      '<option value="' + rol + '">' + rol + '</option>',
      '<option value="' + rol + '" selected>' + rol + '</option>'
    );
  }
  if (aviso === '' && entrenadores.length === 0 && rol === 'practicante') {
    aviso = 'No hay entrenadores para elegir.';
  }
  res.send(pagina.replace(
    '<p id="aviso"></p>',
    '<p id="aviso">' + texto(aviso) + '</p>'
  ));
}

function destinoAlta(aviso, rol) {
  let destino = '/administrador/alta.html?aviso=' + encodeURIComponent(aviso);
  if (rol) destino += '&rol=' + encodeURIComponent(rol);
  return destino;
}

// Dice si el monto es un número finito, mayor que 0 y dentro del tope de la columna.
function montoValido(valor) {
  return Number.isFinite(valor) && valor > 0 && valor <= 99999999.99;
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

// Devuelve el mes actual en formato año-mes.
function mesDeHoy() {
  const hoy = new Date();
  return hoy.getFullYear() + '-' + String(hoy.getMonth() + 1).padStart(2, '0');
}

// Suma la última cuota cobrada de cada practicante activo: es el monto esperado del mes.
async function montoEsperadoActivos() {
  const [filas] = await base.query(
    'SELECT COALESCE(SUM((' +
    'SELECT m.monto FROM MOVIMIENTO m WHERE m.id_practicante = p.id_practicante ' +
    'AND m.tipo = \'cobro\' AND m.monto > 0 ORDER BY m.fecha DESC, m.id_movimiento DESC LIMIT 1' +
    ')), 0) AS esperado FROM PRACTICANTE p WHERE p.estado = \'activo\''
  );
  return Number(filas[0].esperado);
}

// Arma la caja con el cobro y el mes: cobrado y esperado.
async function paginaCaja(res, aviso, mesPedido) {
  const [practicantes] = await base.query(
    'SELECT p.id_practicante, u.nombre FROM PRACTICANTE p JOIN USUARIO u ON u.id_usuario = p.id_usuario ORDER BY u.nombre'
  );
  let opciones = '';
  for (const fila of practicantes) {
    opciones += '<option value="' + fila.id_practicante + '">' + texto(fila.nombre) + '</option>';
  }
  let pagina = fs.readFileSync(path.join(paginas, 'administrador', 'caja.html'), 'utf8');
  pagina = pagina.replace(
    '<option value="">Elegir practicante</option>',
    '<option value="">Elegir practicante</option>' + opciones
  );
  if (aviso === '' && practicantes.length === 0) {
    aviso = 'No hay practicantes para elegir.';
  }

  const pedido = mesPedido || mesDeHoy();
  let cobros = '';
  let esperado = '';
  let mesValor = '';
  const periodo = periodoMes(pedido);
  if (!periodo) {
    aviso = aviso || 'El mes no es válido.';
  } else {
    mesValor = periodo.valor;
    const [filas] = await base.query(
      'SELECT COALESCE(SUM(monto), 0) AS cobros FROM MOVIMIENTO ' +
      'WHERE tipo = ? AND fecha >= ? AND fecha < ?',
      ['cobro', periodo.inicio, periodo.fin]
    );
    cobros = pesos(filas[0].cobros);
    esperado = pesos(await montoEsperadoActivos());
  }
  if (mesValor) {
    pagina = pagina.replace(
      '<input id="mes" name="mes" type="month" required>',
      '<input id="mes" name="mes" type="month" value="' + mesValor + '" required>'
    );
  }
  pagina = pagina.replace('<span id="esperado"></span>', '<span id="esperado">' + texto(esperado) + '</span>');
  pagina = pagina.replace('<span id="cobros"></span>', '<span id="cobros">' + texto(cobros) + '</span>');
  res.send(pagina.replace(
    '<p id="aviso"></p>',
    '<p id="aviso">' + texto(aviso || '') + '</p>'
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

// Arma el día de un entrenador para que el administrador quite horas.
function calendarioFichasEntrenador(turnos, diaElegido, idEntrenador) {
  const dias = diasDeLaSemana();
  let diasHtml = '<nav class="dias" aria-label="Días de la semana">';
  for (const dia of dias) {
    const clase = dia[0] === diaElegido ? ' class="dia-elegido"' : '';
    diasHtml +=
      '<a href="/administrador/fichas.html?ver=entrenadores&id_entrenador=' + idEntrenador +
      '&dia=' + dia[0] + '"' + clase + '>' + dia[1] + '</a>';
  }
  diasHtml += '</nav>';

  const porHora = new Map();
  for (const fila of turnos) {
    if (fila.dia !== diaElegido) continue;
    porHora.set(String(fila.hora).slice(0, 5), fila);
  }

  let hayTurno = false;
  let horas = '<div class="dia-horas">';
  for (let hora = 0; hora < 24; hora += 1) {
    const marca = String(hora).padStart(2, '0') + ':00';
    const fila = porHora.get(marca);
    horas += '<div class="hora-fila"><div class="hora-marca">' + marca + '</div><div class="hora-opciones">';
    if (!fila) {
      horas += '<p class="hora-vacia">Sin turno</p>';
    } else {
      hayTurno = true;
      const lugares = fila.cupo - fila.aceptadas;
      horas +=
        '<label class="hora-en-agenda">' +
        '<input type="checkbox" name="sacar_hora" value="' + marca + '">' +
        '<span>' + tipoDeTurno(fila.tipo) + '</span>' +
        '<span>Cupo ' + fila.cupo + ' · ' + fila.aceptadas + ' · ' + (lugares < 0 ? 0 : lugares) + '</span></label>';
    }
    horas += '</div></div>';
  }
  horas += '</div>';

  if (!hayTurno) {
    return diasHtml + horas;
  }
  return diasHtml +
    '<form method="get" action="/administrador/fichas.html#confirmar-sacar">' +
    '<input type="hidden" name="ver" value="entrenadores">' +
    '<input type="hidden" name="id_entrenador" value="' + idEntrenador + '">' +
    '<input type="hidden" name="dia" value="' + diaElegido + '">' +
    '<input type="hidden" name="sacar" value="1">' +
    horas +
    '<div class="agenda-acciones"><button type="submit">Quitar</button></div></form>';
}

// Arma las fichas: practicantes o agenda de un entrenador, al estilo del resto.
async function paginaFichas(req, res, aviso) {
  await soltarHorariosFijos();
  let pagina = fs.readFileSync(path.join(paginas, 'administrador', 'fichas.html'), 'utf8');
  const ver = String(req.query.ver || 'practicantes') === 'entrenadores' ? 'entrenadores' : 'practicantes';
  const diaElegido = diaPedido(req.query.dia);
  const idEntrenadorPedido = Number(req.query.id_entrenador);

  let tabs =
    '<nav class="dias" aria-label="Fichas">' +
    '<a href="/administrador/fichas.html?ver=practicantes"' +
    (ver === 'practicantes' ? ' class="dia-elegido"' : '') + '>Practicantes</a>' +
    '<a href="/administrador/fichas.html?ver=entrenadores"' +
    (ver === 'entrenadores' ? ' class="dia-elegido"' : '') + '>Entrenadores</a>' +
    '</nav>';

  let contenido = '';
  let confirmar = '';

  if (ver === 'practicantes') {
    const [practicantes] = await base.query(
      'SELECT p.id_practicante, u.nombre, p.estado, EXISTS (' +
      'SELECT 1 FROM MOVIMIENTO m WHERE m.id_practicante = p.id_practicante AND m.tipo = \'cobro\' AND m.monto > 0 ' +
      'AND m.fecha >= DATE_FORMAT(CURDATE(), \'%Y-%m-01\') ' +
      'AND m.fecha < DATE_ADD(DATE_FORMAT(CURDATE(), \'%Y-%m-01\'), INTERVAL 1 MONTH)) AS cuota_al_dia ' +
      'FROM PRACTICANTE p JOIN USUARIO u ON u.id_usuario = p.id_usuario ORDER BY u.nombre'
    );
    const [turnosAceptados] = await base.query(
      'SELECT s.id_practicante, t.dia, TIME_FORMAT(t.hora, \'%H:%i\') AS hora FROM SOLICITUD s ' +
      'JOIN TURNO t ON t.id_turno = s.id_turno WHERE s.estado IN (\'aceptada\', \'baja_pedida\') ORDER BY t.dia, t.hora'
    );
    contenido =
      '<p class="ficha-buscar"><label for="buscar-ficha">Buscar por nombre</label>' +
      '<input id="buscar-ficha" type="search" maxlength="80" autocomplete="off"></p>' +
      '<div class="ficha-lista" id="lista-fichas">';
    for (const fila of practicantes) {
      const turnos = turnosAceptados
        .filter((t) => t.id_practicante === fila.id_practicante)
        .map((t) => texto(t.dia) + ' ' + texto(t.hora))
        .join(' · ');
      contenido +=
        '<article class="ficha-item" data-nombre="' +
        String(fila.nombre).toLowerCase().replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;') +
        '">' +
        '<p class="ficha-nombre">' + texto(fila.nombre) + '</p>' +
        '<p class="ficha-dato">' + texto(fila.estado) + ' · Cuota ' + (fila.cuota_al_dia ? 'sí' : 'no') + '</p>' +
        '<p class="ficha-dato">' + (turnos || 'Sin turno aceptado') + '</p>' +
        '<form method="post" action="/administrador/fichas/estado">' +
        '<input type="hidden" name="id_practicante" value="' + fila.id_practicante + '">' +
        '<input type="hidden" name="estado" value="' + (fila.estado === 'activo' ? 'inactivo' : 'activo') + '">' +
        '<button type="submit">' + (fila.estado === 'activo' ? 'Dar de baja' : 'Activar') + '</button></form></article>';
    }
    if (practicantes.length === 0) contenido += '<p>No hay practicantes.</p>';
    contenido += '</div>';
  } else {
    const [entrenadores] = await base.query(
      'SELECT e.id_entrenador, u.nombre, ' +
      '(SELECT COUNT(*) FROM PRACTICANTE p WHERE p.id_entrenador = e.id_entrenador) AS a_cargo, ' +
      '(SELECT COUNT(*) FROM TURNO t WHERE t.id_entrenador = e.id_entrenador) AS horarios ' +
      'FROM ENTRENADOR e JOIN USUARIO u ON u.id_usuario = e.id_usuario ORDER BY u.nombre'
    );
    const idEntrenador = entrenadores.some((fila) => fila.id_entrenador === idEntrenadorPedido)
      ? idEntrenadorPedido
      : 0;
    let lista =
      '<nav class="dias" aria-label="Entrenadores">';
    for (const fila of entrenadores) {
      const clase = fila.id_entrenador === idEntrenador ? ' class="dia-elegido"' : '';
      lista +=
        '<a href="/administrador/fichas.html?ver=entrenadores&id_entrenador=' + fila.id_entrenador + '"' + clase + '>' +
        texto(fila.nombre) + '</a>';
    }
    lista += '</nav>';
    if (entrenadores.length === 0) {
      contenido = lista + '<p>No hay entrenadores.</p>';
    } else if (idEntrenador === 0) {
      contenido = lista + '<div class="ficha-lista" id="lista-entrenadores-fichas">';
      for (const fila of entrenadores) {
        contenido +=
          '<article class="ficha-item">' +
          '<p class="ficha-nombre">' + texto(fila.nombre) + '</p>' +
          '<p class="ficha-dato">' + fila.horarios + ' horarios · ' + fila.a_cargo + ' a cargo</p>' +
          '<form method="get" action="/administrador/fichas.html">' +
          '<input type="hidden" name="ver" value="entrenadores">' +
          '<input type="hidden" name="id_entrenador" value="' + fila.id_entrenador + '">' +
          '<button type="submit">Ver agenda</button></form></article>';
      }
      contenido += '</div>';
    } else {
      const elegido = entrenadores.find((fila) => fila.id_entrenador === idEntrenador);
      const [turnos] = await base.query(
        'SELECT t.dia, TIME_FORMAT(t.hora, \'%H:%i\') AS hora, t.cupo, t.tipo, ' +
        '(SELECT COUNT(*) FROM SOLICITUD s WHERE s.id_turno = t.id_turno AND s.estado IN (\'aceptada\', \'baja_pedida\')) AS aceptadas ' +
        'FROM TURNO t WHERE t.id_entrenador = ? ORDER BY t.hora',
        [idEntrenador]
      );
      contenido =
        lista +
        '<p class="ficha-dato">' + texto(elegido.nombre) + ' · ' + elegido.a_cargo + ' a cargo</p>' +
        calendarioFichasEntrenador(turnos, diaElegido, idEntrenador);

      if (req.query.sacar === '1') {
        const horas = horasPedidas(req.query.sacar_hora);
        if (!horas || horas.length === 0) {
          aviso = aviso || 'Elegí al menos una hora.';
        } else {
          let ocultos =
            '<input type="hidden" name="confirmar" value="si">' +
            '<input type="hidden" name="id_entrenador" value="' + idEntrenador + '">' +
            '<input type="hidden" name="dia" value="' + texto(diaElegido) + '">';
          for (const hora of horas) {
            ocultos += '<input type="hidden" name="sacar_hora" value="' + texto(hora) + '">';
          }
          confirmar =
            '<div class="confirmar-accion">' +
            '<p>¿Quitás ' + texto(fraseHoras(diaElegido, horas)) + ' de ' + texto(elegido.nombre) + '?</p>' +
            '<div class="agenda-acciones">' +
            '<form method="post" action="/administrador/fichas/turno">' + ocultos +
            '<button type="submit">Confirmar</button></form>' +
            '<form method="get" action="/administrador/fichas.html">' +
            '<input type="hidden" name="ver" value="entrenadores">' +
            '<input type="hidden" name="id_entrenador" value="' + idEntrenador + '">' +
            '<input type="hidden" name="dia" value="' + texto(diaElegido) + '">' +
            '<button type="submit">Volver</button></form></div></div>';
        }
      }
    }
  }

  pagina = pagina.replace(
    '<div id="fichas-vista"></div>',
    () => '<div id="fichas-vista">' + tabs + contenido + '</div>'
  );
  pagina = pagina.replace('<div id="confirmar-sacar"></div>', '<div id="confirmar-sacar">' + confirmar + '</div>');
  res.send(pagina.replace('<p id="aviso"></p>', '<p id="aviso">' + texto(aviso || '') + '</p>'));
}

// El mismo campo vale como nombre o como correo. La contraseña tiene que coincidir.
// Si hay más de una fila, no elige una: pide el correo.
// Si coincide una sola, abre el menú del rol. Si no, deja el aviso y el usuario escrito.
app.post('/ingreso', async (req, res) => {
  const usuario = String(req.body.usuario || '').trim();
  const contrasena = String(req.body.contrasena || '');
  const aviso = (textoAviso) => {
    const pagina = fs.readFileSync(path.join(paginas, 'ingreso.html'), 'utf8');
    const valor = texto(usuario).replace(/"/g, '&quot;');
    res.send(
      pagina
        .replace('<p id="aviso"></p>', '<p id="aviso">' + textoAviso + '</p>')
        .replace(
          '<input id="usuario" name="usuario" type="text" maxlength="120" autocomplete="username" required>',
          '<input id="usuario" name="usuario" type="text" maxlength="120" autocomplete="username" required value="' + valor + '">'
        )
    );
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
      res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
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
      res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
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
    res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
  } finally {
    conexion.release();
  }
}

app.post('/administrador/alta', async (req, res) => {
  await guardarAltaUnificada(req, res);
});

// Las rutas viejas de alta siguen y fijan el tipo.
app.post('/administrador/alta-administrador', async (req, res) => {
  req.body.rol = 'administrador';
  await guardarAltaUnificada(req, res);
});

app.post('/administrador/alta-entrenador', async (req, res) => {
  req.body.rol = 'entrenador';
  await guardarAltaUnificada(req, res);
});

app.post('/administrador/alta-practicante', async (req, res) => {
  req.body.rol = 'practicante';
  await guardarAltaUnificada(req, res);
});

// Métodos de pago que admite un cobro.
function metodosDePago() {
  return ['efectivo', 'transferencia', 'debito', 'credito', 'mercado pago'];
}

// Guarda un cobro. La caja del gimnasio solo registra cobros.
async function guardarCaja(req, res) {
  const fecha = String(req.body.fecha || '');
  const concepto = String(req.body.concepto || '').trim();
  const monto = Number(req.body.monto);
  const metodo = String(req.body.metodo_pago || '');
  const destino = '/administrador/caja.html?aviso=';
  const ancla = '#cobro';
  const idPracticante = Number(req.body.id_practicante);
  if (!Number.isInteger(idPracticante) || idPracticante <= 0) {
    res.redirect(303, destino + 'practicante' + ancla);
    return;
  }
  if (!fechaValida(fecha)) {
    res.redirect(303, destino + 'fecha' + ancla);
    return;
  }
  if (concepto === '' || concepto.length > 160) {
    res.redirect(303, destino + 'concepto' + ancla);
    return;
  }
  if (!metodosDePago().includes(metodo)) {
    res.redirect(303, destino + 'metodo' + ancla);
    return;
  }
  if (!montoValido(monto)) {
    res.redirect(303, destino + 'monto' + ancla);
    return;
  }
  const conexion = await base.getConnection();
  try {
    const [existe] = await conexion.query(
      'SELECT id_practicante FROM PRACTICANTE WHERE id_practicante = ?',
      [idPracticante]
    );
    if (existe.length === 0) {
      res.redirect(303, destino + 'falta' + ancla);
      return;
    }
    await conexion.beginTransaction();
    await conexion.query(
      'INSERT INTO MOVIMIENTO (id_usuario, id_practicante, fecha, concepto, monto, metodo_pago, tipo) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [req.session.id_usuario, idPracticante, fecha, concepto, monto, metodo, 'cobro']
    );
    await conexion.query(
      'UPDATE PRACTICANTE SET cuota_al_dia = (' +
      'SELECT IF(COUNT(*) > 0, 1, 0) FROM MOVIMIENTO ' +
      'WHERE id_practicante = ? AND tipo = ? AND monto > 0 ' +
      "AND fecha >= DATE_FORMAT(CURDATE(), '%Y-%m-01') " +
      "AND fecha < DATE_ADD(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 1 MONTH)" +
      ') WHERE id_practicante = ?',
      [idPracticante, 'cobro', idPracticante]
    );
    await conexion.commit();
    res.redirect(303, destino + 'guardado' + ancla);
  } catch (error) {
    await conexion.rollback();
    res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
  } finally {
    conexion.release();
  }
}

app.post('/administrador/caja', async (req, res) => {
  await guardarCaja(req, res);
});

app.post('/administrador/cobro', async (req, res) => {
  await guardarCaja(req, res);
});

// El pago ya no entra por la caja: vuelve al cobro.
app.post('/administrador/pago', (req, res) => {
  res.redirect(303, '/administrador/caja.html#cobro');
});

app.get('/administrador/mes', (req, res) => {
  let destino = '/administrador/caja.html';
  if (req.query.mes) destino += '?mes=' + encodeURIComponent(String(req.query.mes));
  res.redirect(303, destino + '#mes');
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
        '<div class="confirmar-accion" id="confirmar-sacar">' +
        '<form method="post" action="/entrenador/asignacion/sacar">' +
        '<input type="hidden" name="confirmar" value="si">' +
        '<input type="hidden" name="id_asignacion" value="' + fila.id_asignacion + '">' +
        '<p>¿Quitás ' + texto(fila.rutina) + ' de ' + texto(fila.practicante) + '?</p>' +
        '<button type="submit">Confirmar</button></form>' +
        '<form method="get" action="/entrenador/asignacion.html"><button type="submit">Volver</button></form>' +
        '</div>';
    } else {
      accion =
        '<form method="get" action="/entrenador/asignacion.html">' +
        '<input type="hidden" name="sacar" value="' + fila.id_asignacion + '">' +
        '<button type="submit">Quitar</button></form>';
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

// Junta horas en punto marcadas en la agenda. Varias llegan como lista.
function horasPedidas(valor) {
  if (valor === undefined || valor === '') return [];
  const lista = Array.isArray(valor) ? valor : [valor];
  const horas = [];
  for (const item of lista) {
    const hora = String(item || '');
    if (!/^(?:[01]\d|2[0-3]):00$/.test(hora)) return null;
    if (!horas.includes(hora)) horas.push(hora);
  }
  return horas;
}

// Arma la frase de las horas marcadas de un día.
function fraseHoras(dia, horas) {
  return 'el ' + dia + ' a las ' + horas.join(', ');
}

// Arma el día elegido, de 00:00 a 23:00. Sin turno se marca para guardar; con turno, para sacar.
function calendarioDeAgenda(turnos, diaElegido) {
  const dias = diasDeLaSemana();
  let diasHtml = '<nav class="dias" aria-label="Días de la semana">';
  for (const dia of dias) {
    const clase = dia[0] === diaElegido ? ' class="dia-elegido"' : '';
    diasHtml += '<a href="/entrenador/agenda.html?dia=' + dia[0] + '"' + clase + '>' + dia[1] + '</a>';
  }
  diasHtml += '</nav>';

  const porHora = new Map();
  for (const fila of turnos) {
    if (fila.dia !== diaElegido) continue;
    porHora.set(String(fila.hora).slice(0, 5), fila);
  }

  let horas = '<div class="dia-horas">';
  for (let hora = 0; hora < 24; hora += 1) {
    const marca = String(hora).padStart(2, '0') + ':00';
    const fila = porHora.get(marca);
    horas += '<div class="hora-fila"><div class="hora-marca">' + marca + '</div><div class="hora-opciones">';
    if (!fila) {
      horas +=
        '<label class="hora-libre">' +
        '<input type="checkbox" name="hora" value="' + marca + '">' +
        '<span>Sin turno</span></label>';
    } else {
      const lugares = fila.cupo - fila.aceptadas;
      horas +=
        '<label class="hora-en-agenda">' +
        '<input type="checkbox" name="sacar_hora" value="' + marca + '">' +
        '<span>' + tipoDeTurno(fila.tipo) + '</span>' +
        '<span>Cupo ' + fila.cupo + ' · ' + fila.aceptadas + ' · ' + (lugares < 0 ? 0 : lugares) + '</span></label>';
    }
    horas += '</div></div>';
  }
  horas += '</div>';

  return diasHtml +
    '<form method="post" action="/entrenador/agenda">' +
    '<input type="hidden" name="dia" value="' + diaElegido + '">' +
    '<div class="agenda-campos">' +
    '<p><label for="cupo">Cupo</label>' +
    '<input id="cupo" name="cupo" type="number" min="1" value="1" required></p>' +
    '<p><label for="tipo">Tipo</label>' +
    '<select id="tipo" name="tipo" required>' +
    '<option value="libre">libre</option>' +
    '<option value="con entrenador">con entrenador</option>' +
    '</select></p></div>' +
    horas +
    '<div class="agenda-acciones">' +
    '<button type="submit">Guardar</button>' +
    '<button type="submit" formaction="/entrenador/agenda.html" formmethod="get" name="sacar" value="1">Quitar</button>' +
    '</div></form>';
}

// Arma la agenda del día elegido. Se marcan horas para guardar o sacar.
async function paginaAgenda(req, res, aviso) {
  await soltarHorariosFijos();
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  const diaElegido = diaPedido(req.query.dia);
  const [turnos] = await base.query(
    'SELECT t.dia, TIME_FORMAT(t.hora, \'%H:%i\') AS hora, t.cupo, t.tipo, ' +
    '(SELECT COUNT(*) FROM SOLICITUD s WHERE s.id_turno = t.id_turno AND s.estado IN (\'aceptada\', \'baja_pedida\')) AS aceptadas ' +
    'FROM TURNO t WHERE t.id_entrenador = ? ' +
    'ORDER BY FIELD(t.dia, \'lunes\', \'martes\', \'miercoles\', \'jueves\', \'viernes\', \'sabado\', \'domingo\'), t.hora',
    [idEntrenador]
  );
  let confirmar = '';
  if (req.query.sacar === '1') {
    const horas = horasPedidas(req.query.sacar_hora);
    if (!horas || horas.length === 0) {
      aviso = aviso || 'Elegí al menos una hora.';
    } else {
      let ocultos = '<input type="hidden" name="confirmar" value="si">' +
        '<input type="hidden" name="dia" value="' + texto(diaElegido) + '">';
      for (const hora of horas) {
        ocultos += '<input type="hidden" name="sacar_hora" value="' + texto(hora) + '">';
      }
      confirmar =
        '<div class="confirmar-accion">' +
        '<p>¿Quitás ' + texto(fraseHoras(diaElegido, horas)) + '?</p>' +
        '<div class="agenda-acciones">' +
        '<form method="post" action="/entrenador/agenda/sacar">' + ocultos +
        '<button type="submit">Confirmar</button></form>' +
        '<form method="get" action="/entrenador/agenda.html">' +
        '<input type="hidden" name="dia" value="' + texto(diaElegido) + '">' +
        '<button type="submit">Volver</button></form>' +
        '</div></div>';
    }
  }
  let pagina = fs.readFileSync(path.join(paginas, 'entrenador', 'agenda.html'), 'utf8');
  pagina = pagina.replace(
    '<div id="semana"></div>',
    () => '<div id="semana">' + calendarioDeAgenda(turnos, diaElegido) + '</div>'
  );
  pagina = pagina.replace('<div id="confirmar-sacar"></div>', '<div id="confirmar-sacar">' + confirmar + '</div>');
  res.send(pagina.replace('<p id="aviso"></p>', '<p id="aviso">' + texto(aviso) + '</p>'));
}

// Guarda las horas marcadas del día. Cada hora queda en su turno.
// Otro entrenador puede guardar las mismas horas.
app.post('/entrenador/agenda', async (req, res) => {
  const dia = diaPedido(req.body.dia);
  const cupo = Number(req.body.cupo);
  const tipo = String(req.body.tipo || '');
  const horas = horasPedidas(req.body.hora);
  const destino = '/entrenador/agenda.html?dia=' + encodeURIComponent(dia) + '&aviso=';
  if (!horas || horas.length === 0) {
    res.redirect(303, destino + 'elegi');
    return;
  }
  if (!Number.isInteger(cupo) || cupo < 1 || (tipo !== 'libre' && tipo !== 'con entrenador')) {
    res.redirect(303, destino + 'invalido');
    return;
  }
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  if (idEntrenador === null) {
    res.redirect(303, destino + 'invalido');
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
    const aviso = nuevas === 0 ? 'duplicado' : (ya.size === 0 ? 'guardado' : 'parcial');
    res.redirect(303, destino + aviso);
  } catch (error) {
    await conexion.rollback();
    res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
  } finally {
    conexion.release();
  }
});

// Saca las horas marcadas del día. Pide confirmación antes de sacarlas.
app.post('/entrenador/agenda/sacar', async (req, res) => {
  const dia = diaPedido(req.body.dia);
  const horas = horasPedidas(req.body.sacar_hora);
  const destino = '/entrenador/agenda.html?dia=' + encodeURIComponent(dia) + '&aviso=';
  if (!horas || horas.length === 0) {
    res.redirect(303, destino + 'elegi');
    return;
  }
  if (req.body.confirmar !== 'si') {
    let consulta = '/entrenador/agenda.html?sacar=1&dia=' + encodeURIComponent(dia);
    for (const hora of horas) consulta += '&sacar_hora=' + encodeURIComponent(hora);
    res.redirect(303, consulta + '#confirmar-sacar');
    return;
  }
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  if (idEntrenador === null) {
    res.redirect(303, destino + 'invalido');
    return;
  }
  try {
    const sacados = await sacarTurnos(idEntrenador, dia, horas);
    res.redirect(303, destino + (sacados === 0 ? 'falta' : 'sacado'));
  } catch (error) {
    res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
  }
});

// Junta los turnos marcados. Uno solo llega como texto; varios, como lista.
function idsDePedido(valor) {
  if (valor === undefined || valor === '') return [];
  const lista = Array.isArray(valor) ? valor : [valor];
  const ids = [];
  for (const item of lista) {
    const id = Number(item);
    if (!Number.isInteger(id) || id <= 0) return null;
    if (!ids.includes(id)) ids.push(id);
  }
  return ids;
}

// Escribe el tipo del turno como se lee en el día.
function tipoDeTurno(tipo) {
  if (tipo === 'libre') return 'Libre';
  if (tipo === 'con entrenador') return 'Con entrenador';
  return texto(tipo);
}

// Días de la semana, con el nombre que guarda TURNO.dia.
function diasDeLaSemana() {
  return [
    ['lunes', 'Lunes'],
    ['martes', 'Martes'],
    ['miercoles', 'Miércoles'],
    ['jueves', 'Jueves'],
    ['viernes', 'Viernes'],
    ['sabado', 'Sábado'],
    ['domingo', 'Domingo']
  ];
}

// Deja solo un día de la semana. Si no vale, usa el de hoy.
function diaPedido(valor) {
  const pedido = String(valor || '').trim().toLowerCase();
  for (const dia of diasDeLaSemana()) {
    if (dia[0] === pedido) return pedido;
  }
  return diaDeHoy();
}

// Arma el día elegido, de 00:00 a 23:00. El horario que se puede pedir queda marcado.
function calendarioDeHorarios(turnos, diaElegido) {
  if (turnos.length === 0) {
    return '<p>No hay turnos disponibles.</p>';
  }

  const dias = diasDeLaSemana();
  let diasHtml = '<nav class="dias" aria-label="Días de la semana">';
  for (const dia of dias) {
    const clase = dia[0] === diaElegido ? ' class="dia-elegido"' : '';
    diasHtml += '<a href="/practicante/horarios.html?dia=' + dia[0] + '"' + clase + '>' + dia[1] + '</a>';
  }
  diasHtml += '</nav>';

  const grupos = new Map();
  let hayLibre = false;
  for (const fila of turnos) {
    if (fila.dia !== diaElegido) continue;
    const clave = String(fila.hora).slice(0, 2);
    if (!grupos.has(clave)) grupos.set(clave, []);
    grupos.get(clave).push(fila);
  }

  let horas = '<div class="dia-horas">';
  for (let hora = 0; hora < 24; hora += 1) {
    const marca = String(hora).padStart(2, '0');
    const lista = grupos.get(marca) || [];
    horas += '<div class="hora-fila"><div class="hora-marca">' + marca + ':00</div><div class="hora-opciones">';
    if (lista.length === 0) {
      horas += '<p class="hora-vacia">Sin horario</p>';
    } else {
      for (const fila of lista) {
        const detalle = texto(fila.hora) + ' · ' + tipoDeTurno(fila.tipo) + ' · ' + Number(fila.lugares);
        if (Number(fila.solicitado)) {
          horas += '<p class="hora-pedida">' + texto(fila.entrenador) + '<span>' + detalle + ' · Ya pedido</span></p>';
        } else if (Number(fila.ocupado)) {
          horas += '<p class="hora-tomada">' + texto(fila.entrenador) + '<span>' + detalle + ' · Ya tenés esta hora</span></p>';
        } else {
          hayLibre = true;
          horas +=
            '<label class="hora-libre">' +
            '<input type="checkbox" name="id_turno" value="' + fila.id_turno + '">' +
            '<span>' + texto(fila.entrenador) + '</span>' +
            '<span>' + detalle + '</span>' +
            '</label>';
        }
      }
    }
    horas += '</div></div>';
  }
  horas += '</div>';

  if (!hayLibre) {
    return diasHtml + '<p>Elegí el día y mirá las horas.</p>' + horas;
  }
  return diasHtml +
    '<p>Marcá los horarios de este día y pedilos.</p>' +
    '<form method="post" action="/practicante/horarios">' +
    '<input type="hidden" name="dia" value="' + diaElegido + '">' +
    horas +
    '<p class="pedir-semana"><button type="submit">Pedir</button></p>' +
    '</form>';
}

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
          AND s.estado IN ('aceptada', 'baja_pedida')
      ), 0) AS lugares,
      EXISTS (
        SELECT 1
        FROM SOLICITUD s
        WHERE s.id_turno = t.id_turno
          AND s.id_practicante = p.id_practicante
          AND s.estado IN ('pendiente', 'aceptada', 'baja_pedida')
      ) AS solicitado,
      EXISTS (
        SELECT 1
        FROM SOLICITUD s
        JOIN TURNO otro ON otro.id_turno = s.id_turno
        WHERE s.id_practicante = p.id_practicante
          AND s.estado IN ('pendiente', 'aceptada', 'baja_pedida')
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

  // Lee los pedidos de esta sesión, del más nuevo al más viejo.
  const [pedidos] = await base.query(`
    SELECT
      s.id_solicitud,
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

  const confirmarBaja = Number(req.query.confirmar_baja);
  let confirmarHtml = '';
  if (Number.isInteger(confirmarBaja) && confirmarBaja > 0) {
    const pedido = pedidos.find((fila) => fila.id_solicitud === confirmarBaja && fila.estado === 'aceptada');
    if (pedido) {
      confirmarHtml =
        '<p>¿Pedís la baja de ' + texto(pedido.dia) + ' ' + texto(pedido.hora) + '?</p>' +
        '<form method="post" action="/practicante/horarios/baja">' +
        '<input type="hidden" name="id_solicitud" value="' + pedido.id_solicitud + '">' +
        '<input type="hidden" name="dia" value="' + texto(pedido.dia) + '">' +
        '<input type="hidden" name="confirmar" value="si">' +
        '<button type="submit">Confirmar</button></form>' +
        '<form method="get" action="/practicante/horarios.html">' +
        '<input type="hidden" name="dia" value="' + texto(pedido.dia) + '">' +
        '<button type="submit">Volver</button></form>';
    }
  }

  let filasPedidos = '';
  for (const fila of pedidos) {
    let estado = fila.estado;
    if (estado === 'baja_pedida') estado = 'baja pedida';
    let baja = '';
    if (fila.estado === 'aceptada') {
      baja =
        '<form method="get" action="/practicante/horarios.html">' +
        '<input type="hidden" name="dia" value="' + texto(fila.dia) + '">' +
        '<input type="hidden" name="confirmar_baja" value="' + fila.id_solicitud + '">' +
        '<button type="submit">Pedir baja</button></form>';
    } else if (fila.estado === 'baja_pedida') {
      baja = 'Esperando';
    }
    filasPedidos +=
      '<tr>' +
        '<td>' + texto(fila.dia) + '</td>' +
        '<td>' + texto(fila.hora) + '</td>' +
        '<td>' + texto(fila.entrenador) + '</td>' +
        '<td>' + texto(estado) + '</td>' +
        '<td>' + baja + '</td>' +
      '</tr>';
  }

  if (pedidos.length === 0) {
    filasPedidos = '<tr><td colspan="5">No hay solicitudes realizadas.</td></tr>';
  }

  const diaElegido = diaPedido(req.query.dia);
  pagina = pagina.replace(
    '<div id="semana"></div>',
    () => '<div id="semana">' + calendarioDeHorarios(turnos, diaElegido) + '</div>'
  );

  pagina = pagina.replace(
    '<div id="confirmar-baja"></div>',
    '<div id="confirmar-baja">' + confirmarHtml + '</div>'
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
    'WHERE p.id_usuario = ? AND s.estado IN (\'aceptada\', \'baja_pedida\') AND t.dia = ? ORDER BY t.hora',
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
    'WHERE p.id_usuario = ? AND s.estado IN (\'pendiente\', \'aceptada\', \'baja_pedida\') AND t.dia = ?',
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
        '(SELECT COUNT(*) FROM SOLICITUD s WHERE s.id_turno = t.id_turno AND s.estado IN (\'aceptada\', \'baja_pedida\')) AS aceptadas, ' +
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

// Guarda las solicitudes pendientes del practicante de la sesión.
app.post('/practicante/horarios', async (req, res) => {
  const ids = idsDePedido(req.body && req.body.id_turno);
  const diaVuelta = diaPedido(req.body && req.body.dia);
  const destino = '/practicante/horarios.html?dia=' + encodeURIComponent(diaVuelta) + '&aviso=';

  if (ids === null) {
    res.redirect(303, destino + 'invalido');
    return;
  }
  if (ids.length === 0) {
    res.redirect(303, destino + 'elegi');
    return;
  }

  const conexion = await base.getConnection();
  try {
    await conexion.beginTransaction();
    const [practicantes] = await conexion.query(
      'SELECT p.id_practicante, p.estado, EXISTS (' +
      'SELECT 1 FROM MOVIMIENTO m WHERE m.id_practicante = p.id_practicante AND m.tipo = \'cobro\' AND m.monto > 0 ' +
      'AND m.fecha >= DATE_FORMAT(CURDATE(), \'%Y-%m-01\') ' +
      'AND m.fecha < DATE_ADD(DATE_FORMAT(CURDATE(), \'%Y-%m-01\'), INTERVAL 1 MONTH)) AS cuota ' +
      'FROM PRACTICANTE p WHERE p.id_usuario = ? FOR UPDATE',
      [req.session.id_usuario]
    );

    if (practicantes.length === 0) {
      await conexion.rollback();
      res.redirect(303, destino + 'invalido');
      return;
    }

    const practicante = practicantes[0];
    if (practicante.estado === 'inactivo') {
      await conexion.rollback();
      res.redirect(303, destino + 'inactivo');
      return;
    }
    if (!practicante.cuota) {
      await conexion.rollback();
      res.redirect(303, destino + 'sin_cuota');
      return;
    }

    const [ocupadas] = await conexion.query(
      'SELECT t.dia, TIME_FORMAT(t.hora, \'%H:%i\') AS hora FROM SOLICITUD s ' +
      'JOIN TURNO t ON t.id_turno = s.id_turno ' +
      'WHERE s.id_practicante = ? AND s.estado IN (\'pendiente\', \'aceptada\', \'baja_pedida\') FOR UPDATE',
      [practicante.id_practicante]
    );
    const tomadas = new Set(ocupadas.map((fila) => fila.dia + '|' + fila.hora));
    let guardadas = 0;
    let falla = '';

    for (const idTurno of ids) {
      const [turnos] = await conexion.query(
        'SELECT id_turno, dia, TIME_FORMAT(hora, \'%H:%i\') AS hora FROM TURNO WHERE id_turno = ? FOR UPDATE',
        [idTurno]
      );
      if (turnos.length === 0) {
        if (falla === '') falla = 'invalido';
        continue;
      }

      // Una pendiente, aceptada o baja pedida no se vuelve a pedir. Una rechazada sí.
      const [existentes] = await conexion.query(
        'SELECT id_solicitud FROM SOLICITUD WHERE id_practicante = ? AND id_turno = ? AND estado IN (\'pendiente\', \'aceptada\', \'baja_pedida\')',
        [practicante.id_practicante, idTurno]
      );
      if (existentes.length > 0) {
        if (falla === '') falla = 'duplicado';
        continue;
      }

      // La misma hora con otro entrenador no se puede pedir: no entrena en dos lugares a la vez.
      const clave = turnos[0].dia + '|' + turnos[0].hora;
      if (tomadas.has(clave)) {
        if (falla === '') falla = 'ocupado';
        continue;
      }

      await conexion.query(
        'INSERT INTO SOLICITUD (id_practicante, id_turno, estado) VALUES (?, ?, ?)',
        [practicante.id_practicante, idTurno, 'pendiente']
      );
      tomadas.add(clave);
      guardadas += 1;
    }

    await conexion.commit();
    let aviso = 'solicitado';
    if (guardadas === 0) aviso = falla || 'invalido';
    else if (guardadas < ids.length) aviso = 'parcial';
    else if (guardadas > 1) aviso = 'pedidos';
    res.redirect(303, destino + aviso);
  } catch (error) {
    await conexion.rollback();
    res.status(500).send(
      '<p>No se pudo guardar. ' + texto(error.message) + '</p>'
    );
  } finally {
    conexion.release();
  }
});

// Pide la baja de un turno aceptado. El entrenador la acepta o la rechaza.
app.post('/practicante/horarios/baja', async (req, res) => {
  const idSolicitud = Number(req.body.id_solicitud);
  const diaVuelta = diaPedido(req.body && req.body.dia);
  const destino = '/practicante/horarios.html?dia=' + encodeURIComponent(diaVuelta) + '&aviso=';
  if (!Number.isInteger(idSolicitud) || idSolicitud <= 0) {
    res.redirect(303, destino + 'invalido');
    return;
  }
  if (req.body.confirmar !== 'si') {
    res.redirect(303, '/practicante/horarios.html?dia=' + encodeURIComponent(diaVuelta) + '&confirmar_baja=' + idSolicitud);
    return;
  }
  try {
    const [resultado] = await base.query(
      'UPDATE SOLICITUD s JOIN PRACTICANTE p ON p.id_practicante = s.id_practicante ' +
      'SET s.estado = \'baja_pedida\' WHERE s.id_solicitud = ? AND p.id_usuario = ? AND s.estado = \'aceptada\'',
      [idSolicitud, req.session.id_usuario]
    );
    if (resultado.affectedRows === 0) {
      const [actual] = await base.query(
        'SELECT s.estado FROM SOLICITUD s JOIN PRACTICANTE p ON p.id_practicante = s.id_practicante ' +
        'WHERE s.id_solicitud = ? AND p.id_usuario = ?',
        [idSolicitud, req.session.id_usuario]
      );
      if (actual.length > 0 && actual[0].estado === 'baja_pedida') {
        res.redirect(303, destino + 'baja_ya');
        return;
      }
      res.redirect(303, destino + 'sin_aceptada');
      return;
    }
    res.redirect(303, destino + 'baja_pedida');
  } catch (error) {
    res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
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
      'WHERE s.id_turno = ? AND s.estado IN (\'aceptada\', \'baja_pedida\') AND p.id_usuario = ? AND t.dia = ? FOR UPDATE',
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
      'WHERE s.id_practicante = ? AND s.estado IN (\'pendiente\', \'aceptada\', \'baja_pedida\') AND t.dia = ? AND t.hora = ? AND s.id_turno <> ?',
      [fijo[0].id_practicante, fijo[0].dia, nuevo[0].hora, idTurno]
    );
    if (cruce.length > 0) {
      await conexion.rollback();
      res.redirect(303, destino + 'ocupada');
      return;
    }
    const [ocupados] = await conexion.query(
      'SELECT (SELECT COUNT(*) FROM SOLICITUD s WHERE s.id_turno = ? AND s.estado IN (\'aceptada\', \'baja_pedida\')) ' +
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

// La consulta del practicante pasa al chat con su entrenador.
app.post('/practicante/consulta', async (req, res) => {
  const pregunta = String(req.body.pregunta || '').trim();
  if (pregunta === '' || pregunta.length > 255) {
    res.redirect(303, menuPracticante('invalida', 0));
    return;
  }
  try {
    const [practicantes] = await base.query(
      'SELECT ue.id_usuario AS id_entrenador_usuario FROM PRACTICANTE p ' +
      'JOIN ENTRENADOR e ON e.id_entrenador = p.id_entrenador ' +
      'JOIN USUARIO ue ON ue.id_usuario = e.id_usuario WHERE p.id_usuario = ?',
      [req.session.id_usuario]
    );
    if (practicantes.length === 0) {
      res.redirect(303, menuPracticante('sin_entrenador', 0));
      return;
    }
    await guardarMensaje(
      req,
      res,
      practicantes[0].id_entrenador_usuario,
      pregunta,
      (aviso, id) => menuPracticante(aviso === 'vacio' ? 'invalida' : (aviso === 'enviado' ? 'enviada' : aviso), id)
    );
  } catch (error) {
    res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
  }
});

// Arma las acciones con confirmación de un pedido de este entrenador.
function accionesSolicitud(fila, confirmar, accion, botones) {
  const oculto = '<input type="hidden" name="id_solicitud" value="' + fila.id_solicitud + '">';
  if (confirmar === fila.id_solicitud && botones.some((b) => b.accion === accion)) {
    const elegido = botones.find((b) => b.accion === accion);
    return '<p>' + elegido.pregunta + '</p>' +
      '<form method="post" action="' + elegido.ruta + '">' + oculto +
      '<input type="hidden" name="confirmar" value="si">' +
      '<button type="submit">Confirmar</button></form>' +
      '<form method="get" action="/entrenador/solicitudes.html"><button type="submit">Volver</button></form>';
  }
  let html = '';
  for (const boton of botones) {
    html +=
      '<form method="get" action="/entrenador/solicitudes.html">' +
      '<input type="hidden" name="confirmar" value="' + fila.id_solicitud + '">' +
      '<input type="hidden" name="accion" value="' + boton.accion + '">' +
      '<button type="submit">' + boton.etiqueta + '</button></form>';
  }
  return html;
}

// Arma pedidos nuevos, pedidos de baja y la clase aceptada. Cada decisión pide confirmación.
async function paginaSolicitudes(req, res, aviso) {
  await soltarHorariosFijos();
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  const confirmar = Number(req.query.confirmar);
  const accion = String(req.query.accion || 'aceptar');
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
    const acciones = accionesSolicitud(fila, confirmar, accion, [
      { accion: 'aceptar', etiqueta: 'Aceptar', pregunta: '¿Aceptás este pedido?', ruta: '/entrenador/solicitudes/aceptar' },
      { accion: 'rechazar', etiqueta: 'Rechazar', pregunta: '¿Rechazás este pedido?', ruta: '/entrenador/solicitudes/rechazar' }
    ]);
    filas +=
      '<tr>' +
      '<td>' + texto(fila.nombre) + '</td>' +
      '<td>' + texto(fila.dia) + ' ' + texto(fila.hora) + '</td>' +
      '<td>' + acciones + '</td></tr>';
  }
  if (pedidos.length === 0) {
    filas = '<tr><td colspan="3">No hay pedidos.</td></tr>';
  }

  const [bajas] = await base.query(
    'SELECT s.id_solicitud, u.nombre, t.dia, TIME_FORMAT(t.hora, \'%H:%i\') AS hora ' +
    'FROM SOLICITUD s ' +
    'JOIN TURNO t ON t.id_turno = s.id_turno ' +
    'JOIN PRACTICANTE p ON p.id_practicante = s.id_practicante ' +
    'JOIN USUARIO u ON u.id_usuario = p.id_usuario ' +
    'WHERE t.id_entrenador = ? AND s.estado = \'baja_pedida\' ' +
    'ORDER BY s.id_solicitud DESC',
    [idEntrenador]
  );
  let filasBaja = '';
  for (const fila of bajas) {
    const acciones = accionesSolicitud(fila, confirmar, accion, [
      { accion: 'aceptar_baja', etiqueta: 'Aceptar baja', pregunta: '¿Aceptás la baja de este practicante?', ruta: '/entrenador/solicitudes/aceptar-baja' },
      { accion: 'rechazar_baja', etiqueta: 'Rechazar baja', pregunta: '¿Rechazás la baja? Sigue en la clase.', ruta: '/entrenador/solicitudes/rechazar-baja' }
    ]);
    filasBaja +=
      '<tr>' +
      '<td>' + texto(fila.nombre) + '</td>' +
      '<td>' + texto(fila.dia) + ' ' + texto(fila.hora) + '</td>' +
      '<td>' + acciones + '</td></tr>';
  }
  if (bajas.length === 0) {
    filasBaja = '<tr><td colspan="3">No hay pedidos de baja.</td></tr>';
  }

  const [clase] = await base.query(
    'SELECT s.id_solicitud, u.nombre, t.dia, TIME_FORMAT(t.hora, \'%H:%i\') AS hora ' +
    'FROM SOLICITUD s ' +
    'JOIN TURNO t ON t.id_turno = s.id_turno ' +
    'JOIN PRACTICANTE p ON p.id_practicante = s.id_practicante ' +
    'JOIN USUARIO u ON u.id_usuario = p.id_usuario ' +
    'WHERE t.id_entrenador = ? AND s.estado = \'aceptada\' ' +
    'ORDER BY FIELD(t.dia, \'lunes\', \'martes\', \'miercoles\', \'jueves\', \'viernes\', \'sabado\', \'domingo\'), t.hora, u.nombre',
    [idEntrenador]
  );
  let filasClase = '';
  for (const fila of clase) {
    const acciones = accionesSolicitud(fila, confirmar, accion, [
      { accion: 'dar_baja', etiqueta: 'Dar de baja', pregunta: '¿Das de baja a este practicante de la clase?', ruta: '/entrenador/solicitudes/dar-baja' }
    ]);
    filasClase +=
      '<tr>' +
      '<td>' + texto(fila.nombre) + '</td>' +
      '<td>' + texto(fila.dia) + ' ' + texto(fila.hora) + '</td>' +
      '<td>' + acciones + '</td></tr>';
  }
  if (clase.length === 0) {
    filasClase = '<tr><td colspan="3">No hay practicantes en clase.</td></tr>';
  }

  let pagina = fs.readFileSync(path.join(paginas, 'entrenador', 'solicitudes.html'), 'utf8');
  pagina = pagina.replace('<tbody id="lista-solicitudes"></tbody>', '<tbody id="lista-solicitudes">' + filas + '</tbody>');
  pagina = pagina.replace('<tbody id="lista-bajas"></tbody>', '<tbody id="lista-bajas">' + filasBaja + '</tbody>');
  pagina = pagina.replace('<tbody id="lista-clase"></tbody>', '<tbody id="lista-clase">' + filasClase + '</tbody>');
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
      'SELECT 1 FROM MOVIMIENTO m WHERE m.id_practicante = p.id_practicante AND m.tipo = \'cobro\' AND m.monto > 0 ' +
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
    if (fila[0].estado !== 'pendiente') {
      await conexion.rollback();
      res.redirect(303, destino + 'ajena');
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
      'SELECT COUNT(*) AS aceptadas FROM SOLICITUD WHERE id_turno = ? AND estado IN (\'aceptada\', \'baja_pedida\') FOR UPDATE',
      [fila[0].id_turno]
    );
    if (cuenta[0].aceptadas >= fila[0].cupo) {
      await conexion.rollback();
      res.redirect(303, destino + 'lleno');
      return;
    }
    const [cruce] = await conexion.query(
      'SELECT 1 FROM SOLICITUD s JOIN TURNO t ON t.id_turno = s.id_turno ' +
      'WHERE s.id_practicante = ? AND s.estado IN (\'aceptada\', \'baja_pedida\') AND t.dia = ? AND t.hora = ? AND s.id_solicitud <> ? FOR UPDATE',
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

// Rechaza un pedido pendiente. No toca una aceptada ni una baja pedida.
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
    const [resultado] = await base.query(
      'UPDATE SOLICITUD s JOIN TURNO t ON t.id_turno = s.id_turno ' +
      'SET s.estado = \'rechazada\' WHERE s.id_solicitud = ? AND t.id_entrenador = ? AND s.estado = \'pendiente\'',
      [idSolicitud, idEntrenador]
    );
    res.redirect(303, destino + (resultado.affectedRows === 0 ? 'ajena' : 'rechazada'));
  } catch (error) {
    res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
  }
});

// Acepta la baja pedida por el practicante. El lugar queda libre.
app.post('/entrenador/solicitudes/aceptar-baja', async (req, res) => {
  const idSolicitud = Number(req.body.id_solicitud);
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  const destino = '/entrenador/solicitudes.html?aviso=';
  if (idEntrenador === null || !Number.isInteger(idSolicitud) || idSolicitud <= 0) {
    res.redirect(303, destino + 'ajena');
    return;
  }
  if (req.body.confirmar !== 'si') {
    res.redirect(303, '/entrenador/solicitudes.html?confirmar=' + idSolicitud + '&accion=aceptar_baja');
    return;
  }
  try {
    const [resultado] = await base.query(
      'UPDATE SOLICITUD s JOIN TURNO t ON t.id_turno = s.id_turno ' +
      'SET s.estado = \'rechazada\' WHERE s.id_solicitud = ? AND t.id_entrenador = ? AND s.estado = \'baja_pedida\'',
      [idSolicitud, idEntrenador]
    );
    res.redirect(303, destino + (resultado.affectedRows === 0 ? 'ajena' : 'baja_ok'));
  } catch (error) {
    res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
  }
});

// Rechaza la baja pedida. El practicante sigue en la clase.
app.post('/entrenador/solicitudes/rechazar-baja', async (req, res) => {
  const idSolicitud = Number(req.body.id_solicitud);
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  const destino = '/entrenador/solicitudes.html?aviso=';
  if (idEntrenador === null || !Number.isInteger(idSolicitud) || idSolicitud <= 0) {
    res.redirect(303, destino + 'ajena');
    return;
  }
  if (req.body.confirmar !== 'si') {
    res.redirect(303, '/entrenador/solicitudes.html?confirmar=' + idSolicitud + '&accion=rechazar_baja');
    return;
  }
  try {
    const [resultado] = await base.query(
      'UPDATE SOLICITUD s JOIN TURNO t ON t.id_turno = s.id_turno ' +
      'SET s.estado = \'aceptada\' WHERE s.id_solicitud = ? AND t.id_entrenador = ? AND s.estado = \'baja_pedida\'',
      [idSolicitud, idEntrenador]
    );
    res.redirect(303, destino + (resultado.affectedRows === 0 ? 'ajena' : 'baja_no'));
  } catch (error) {
    res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
  }
});

// Da de baja a un practicante de la clase. Pide confirmación.
app.post('/entrenador/solicitudes/dar-baja', async (req, res) => {
  const idSolicitud = Number(req.body.id_solicitud);
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  const destino = '/entrenador/solicitudes.html?aviso=';
  if (idEntrenador === null || !Number.isInteger(idSolicitud) || idSolicitud <= 0) {
    res.redirect(303, destino + 'ajena');
    return;
  }
  if (req.body.confirmar !== 'si') {
    res.redirect(303, '/entrenador/solicitudes.html?confirmar=' + idSolicitud + '&accion=dar_baja');
    return;
  }
  try {
    const [resultado] = await base.query(
      'UPDATE SOLICITUD s JOIN TURNO t ON t.id_turno = s.id_turno ' +
      'SET s.estado = \'rechazada\' WHERE s.id_solicitud = ? AND t.id_entrenador = ? AND s.estado = \'aceptada\'',
      [idSolicitud, idEntrenador]
    );
    res.redirect(303, destino + (resultado.affectedRows === 0 ? 'ajena' : 'dada_baja'));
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

// Vuelve al inicio del entrenador y deja abierta la conversación con esa persona.
function menuEntrenador(aviso, idUsuarioChat) {
  let destino = '/entrenador/menu.html?aviso=' + aviso;
  const id = Number(idUsuarioChat);
  if (Number.isInteger(id) && id > 0) destino += '&chat=' + id;
  return destino + '#chat';
}

// Vuelve al inicio del administrador y deja abierto el chat con esa persona.
function menuAdministrador(aviso, idUsuarioChat) {
  let destino = '/administrador/menu.html?aviso=' + aviso;
  const id = Number(idUsuarioChat);
  if (Number.isInteger(id) && id > 0) destino += '&chat=' + id;
  return destino + '#chat';
}

// Vuelve al inicio del practicante y deja abierto el chat con esa persona.
function menuPracticante(aviso, idUsuarioChat) {
  let destino = '/practicante/menu.html?aviso=' + aviso;
  const id = Number(idUsuarioChat);
  if (Number.isInteger(id) && id > 0) destino += '&chat=' + id;
  return destino + '#chat';
}

// Ordena el par de usuarios para guardar el mensaje.
function parUsuarios(idUno, idDos) {
  const a = Number(idUno);
  const b = Number(idDos);
  return a < b ? [a, b] : [b, a];
}

// Arma la conversación: se busca el nombre, se inicia el chat y los iniciados se maximizan al tocarlos.
async function bloqueConversacion(yo, abierto, buscar, rutaMenu, rutaEnviar, rutaBorrar, extras) {
  const extrasLimpios = extras || {};
  const queryExtra = Object.keys(extrasLimpios)
    .filter((clave) => Number(extrasLimpios[clave]) > 0)
    .map((clave) => clave + '=' + Number(extrasLimpios[clave]))
    .join('&');
  const ancla = '#chat';
  const conExtra = (idChat) => {
    const partes = [];
    if (queryExtra) partes.push(queryExtra);
    if (idChat > 0) partes.push('chat=' + idChat);
    return rutaMenu + (partes.length === 0 ? ancla : '?' + partes.join('&') + ancla);
  };
  const ocultos = Object.keys(extrasLimpios)
    .filter((clave) => Number(extrasLimpios[clave]) > 0)
    .map((clave) => '<input type="hidden" name="' + clave + '" value="' + Number(extrasLimpios[clave]) + '">')
    .join('');
  const nombreCampo = 'id_usuario';

  let html =
    '<section id="chat" data-ruta-menu="' + texto(rutaMenu) + '" data-param-chat="chat">' +
    '<h2>Chat</h2>' +
    '<form class="buscar-chat" method="get" action="' + rutaMenu + ancla + '" autocomplete="off">' +
    ocultos +
    '<p><label for="buscar-chat">Buscar por nombre</label>' +
    '<input id="buscar-chat" name="buscar" type="search" maxlength="120" value="' + texto(buscar) + '" autocomplete="off"></p>' +
    '</form>' +
    '<div id="resultado-buscar">';

  const textoBuscar = String(buscar || '').trim();
  if (textoBuscar !== '') {
    const [hallados] = await base.query(
      'SELECT id_usuario, nombre FROM USUARIO WHERE id_usuario <> ? AND nombre LIKE ? ORDER BY nombre LIMIT 20',
      [yo, '%' + textoBuscar + '%']
    );
    if (hallados.length === 0) {
      html += '<p>No hay nadie con ese nombre.</p>';
    } else {
      html += '<nav class="chats chats-iniciar" aria-label="Resultado de la búsqueda">';
      for (const fila of hallados) {
        const actual = fila.id_usuario === abierto ? ' aria-current="page"' : '';
        html +=
          '<a href="' + conExtra(fila.id_usuario) + '"' + actual + '>' +
          '<span>' + texto(fila.nombre) + '</span>' +
          '<span class="iniciar-chat">Iniciar</span></a>';
      }
      html += '</nav>';
    }
  }
  html += '</div>';

  const [iniciados] = await base.query(
    'SELECT u.id_usuario, u.nombre, MAX(m.fecha) AS ultimo FROM MENSAJE m ' +
    'JOIN USUARIO u ON u.id_usuario = IF(m.id_usuario_a = ?, m.id_usuario_b, m.id_usuario_a) ' +
    'WHERE m.id_usuario_a = ? OR m.id_usuario_b = ? ' +
    'GROUP BY u.id_usuario, u.nombre ORDER BY u.nombre',
    [yo, yo, yo]
  );
  const sugeridos = Array.isArray(extrasLimpios.sugeridos) ? extrasLimpios.sugeridos : [];
  const listaChats = [];
  for (const fila of sugeridos) {
    const id = Number(fila.id_usuario);
    if (!Number.isInteger(id) || id <= 0 || id === yo) continue;
    if (listaChats.some((item) => item.id_usuario === id)) continue;
    listaChats.push({ id_usuario: id, nombre: fila.nombre });
  }
  for (const fila of iniciados) {
    if (listaChats.some((item) => item.id_usuario === fila.id_usuario)) continue;
    listaChats.push({ id_usuario: fila.id_usuario, nombre: fila.nombre });
  }
  listaChats.sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es', { sensitivity: 'base' }));
  html += '<h3 class="chats-titulo">Chats iniciados</h3>';
  if (listaChats.length === 0) {
    html += '<p>Todavía no hay chats iniciados.</p>';
  } else {
    html += '<nav class="chats chats-lista" id="lista-chats-iniciados" aria-label="Chats iniciados">';
    for (const fila of listaChats) {
      const actual = fila.id_usuario === abierto ? ' aria-current="page"' : '';
      html +=
        '<a class="chat-item" href="' + conExtra(fila.id_usuario) + '"' + actual +
        ' data-nombre="' + String(fila.nombre).toLowerCase().replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;') + '">' +
        texto(fila.nombre) + '</a>';
    }
    html += '</nav>';
  }

  if (abierto > 0 && abierto !== yo) {
    const [persona] = await base.query(
      'SELECT id_usuario, nombre FROM USUARIO WHERE id_usuario = ?',
      [abierto]
    );
    if (persona.length === 0) {
      html += '<p>Esa persona no está.</p></section>';
      return html;
    }
    const [a, b] = parUsuarios(yo, abierto);
    const [mensajes] = await base.query(
      'SELECT m.id_mensaje, m.texto, ua.nombre AS autor FROM MENSAJE m ' +
      'JOIN USUARIO ua ON ua.id_usuario = m.id_autor ' +
      'WHERE m.id_usuario_a = ? AND m.id_usuario_b = ? ORDER BY m.fecha ASC, m.id_mensaje ASC',
      [a, b]
    );
    html += '<div class="chat-abierto"><p class="chat-titulo">' + texto(persona[0].nombre) + '</p>';
    for (const fila of mensajes) {
      html +=
        '<div class="charla"><div class="mensaje"><p class="quien">' + texto(fila.autor) + '</p><p>' + texto(fila.texto) + '</p>' +
        '<div class="acciones"><form method="post" action="' + rutaBorrar + '">' +
        ocultos +
        '<input type="hidden" name="' + nombreCampo + '" value="' + abierto + '">' +
        '<input type="hidden" name="id_mensaje" value="' + fila.id_mensaje + '">' +
        '<button class="borrar" type="submit">Borrar</button></form></div></div></div>';
    }
    html +=
      '<form method="post" action="' + rutaEnviar + '">' +
      ocultos +
      '<input type="hidden" name="' + nombreCampo + '" value="' + abierto + '">' +
      '<p><label for="texto-chat">Mensaje</label>' +
      '<input id="texto-chat" name="texto" type="text" maxlength="255" required></p>' +
      '<p class="pedir-semana"><button type="submit">Enviar</button></p></form></div>';
  }

  html += '</section>';
  return html;
}

// Guarda un mensaje entre la sesión y la otra persona.
async function guardarMensaje(req, res, idDestino, textoMensaje, volver) {
  if (textoMensaje === '' || textoMensaje.length > 255) {
    res.redirect(303, volver('vacio', idDestino));
    return;
  }
  if (!Number.isInteger(idDestino) || idDestino <= 0 || idDestino === req.session.id_usuario) {
    res.redirect(303, volver('ajena', 0));
    return;
  }
  try {
    const [persona] = await base.query('SELECT id_usuario FROM USUARIO WHERE id_usuario = ?', [idDestino]);
    if (persona.length === 0) {
      res.redirect(303, volver('ajena', 0));
      return;
    }
    const [a, b] = parUsuarios(req.session.id_usuario, idDestino);
    await base.query(
      'INSERT INTO MENSAJE (id_usuario_a, id_usuario_b, id_autor, texto) VALUES (?, ?, ?, ?)',
      [a, b, req.session.id_usuario, textoMensaje]
    );
    res.redirect(303, volver('enviado', idDestino));
  } catch (error) {
    res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
  }
}

// Borra un mensaje de una conversación de la sesión.
async function borrarMensaje(req, res, idMensaje, idDestino, volver) {
  if (!Number.isInteger(idMensaje) || idMensaje <= 0) {
    res.redirect(303, volver('ajena', idDestino));
    return;
  }
  try {
    const [resultado] = await base.query(
      'DELETE FROM MENSAJE WHERE id_mensaje = ? AND (id_usuario_a = ? OR id_usuario_b = ?)',
      [idMensaje, req.session.id_usuario, req.session.id_usuario]
    );
    res.redirect(303, volver(resultado.affectedRows === 0 ? 'ajena' : 'borrada', idDestino));
  } catch (error) {
    res.status(500).send('<p>No se pudo borrar. ' + texto(error.message) + '</p>');
  }
}

// La respuesta del entrenador pasa al chat. Ya no se usa la fila de CONSULTA.
app.post('/entrenador/consultas', async (req, res) => {
  const respuesta = String(req.body.respuesta || '').trim();
  const idPracticante = Number(req.body.id_practicante);
  let idUsuario = Number(req.body.id_usuario);
  if (respuesta === '' || respuesta.length > 255) {
    res.redirect(303, menuEntrenador('falta', idUsuario));
    return;
  }
  try {
    if ((!Number.isInteger(idUsuario) || idUsuario <= 0) && Number.isInteger(idPracticante) && idPracticante > 0) {
      const [persona] = await base.query(
        'SELECT id_usuario FROM PRACTICANTE WHERE id_practicante = ?',
        [idPracticante]
      );
      idUsuario = persona.length > 0 ? persona[0].id_usuario : 0;
    }
    await guardarMensaje(
      req,
      res,
      idUsuario,
      respuesta,
      (aviso, id) => menuEntrenador(aviso === 'vacio' ? 'falta' : (aviso === 'enviado' ? 'guardada' : aviso), id)
    );
  } catch (error) {
    res.status(500).send('<p>No se pudo guardar. ' + texto(error.message) + '</p>');
  }
});

// Pasa las consultas viejas al chat y borra lo que ya cumplió siete días.
async function borrarConsultasVencidas() {
  await pasarConsultasAMensajes();
  await base.query('DELETE FROM CONSULTA WHERE fecha < DATE_SUB(NOW(), INTERVAL 7 DAY)');
  await base.query('DELETE FROM MENSAJE WHERE fecha < DATE_SUB(NOW(), INTERVAL 7 DAY)');
}

// Lleva cada consulta al chat entre el practicante y su entrenador. La tabla CONSULTA queda vacía.
async function pasarConsultasAMensajes() {
  const [filas] = await base.query(
    'SELECT c.id_consulta, c.pregunta, c.respuesta, c.fecha, ' +
    'p.id_usuario AS id_practicante_usuario, e.id_usuario AS id_entrenador_usuario ' +
    'FROM CONSULTA c ' +
    'JOIN PRACTICANTE p ON p.id_practicante = c.id_practicante ' +
    'JOIN ENTRENADOR e ON e.id_entrenador = c.id_entrenador ' +
    'ORDER BY c.fecha ASC, c.id_consulta ASC'
  );
  for (const fila of filas) {
    const [a, b] = parUsuarios(fila.id_practicante_usuario, fila.id_entrenador_usuario);
    await base.query(
      'INSERT INTO MENSAJE (id_usuario_a, id_usuario_b, id_autor, texto, fecha) VALUES (?, ?, ?, ?, ?)',
      [a, b, fila.id_practicante_usuario, fila.pregunta, fila.fecha]
    );
    if (fila.respuesta) {
      await base.query(
        'INSERT INTO MENSAJE (id_usuario_a, id_usuario_b, id_autor, texto, fecha) VALUES (?, ?, ?, ?, ?)',
        [a, b, fila.id_entrenador_usuario, fila.respuesta, fila.fecha]
      );
    }
    await base.query('DELETE FROM CONSULTA WHERE id_consulta = ?', [fila.id_consulta]);
  }
}

// Suelta el horario fijo si la ficha está inactiva o si este mes no tiene un cobro mayor que 0.
async function soltarHorariosFijos() {
  await cerrarRutinasDelDia();
  await base.query(
    'UPDATE SOLICITUD s JOIN PRACTICANTE p ON p.id_practicante = s.id_practicante ' +
    'SET s.estado = \'rechazada\' WHERE s.estado IN (\'aceptada\', \'baja_pedida\') AND (' +
    'p.estado = \'inactivo\' OR NOT EXISTS (' +
    'SELECT 1 FROM MOVIMIENTO m WHERE m.id_practicante = p.id_practicante AND m.tipo = \'cobro\' AND m.monto > 0 ' +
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
      'WHERE s.id_practicante = ? AND s.estado IN (\'aceptada\', \'baja_pedida\') AND t.dia = ?',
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

// Arma el inicio del administrador. La cuota sale de un cobro mayor que 0 en el mes, igual que la ficha.
// La conversación es con la persona elegida.
async function paginaMenuAdministrador(req, res, aviso, chat) {
  await borrarConsultasVencidas();
  await soltarHorariosFijos();
  const dia = diaDeHoy();
  const corte = "m.fecha >= DATE_FORMAT(CURDATE(), '%Y-%m-01') AND m.fecha < DATE_ADD(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 1 MONTH)";
  const [deben] = await base.query(
    'SELECT u.nombre, p.estado FROM PRACTICANTE p JOIN USUARIO u ON u.id_usuario = p.id_usuario ' +
    'WHERE NOT EXISTS (SELECT 1 FROM MOVIMIENTO m WHERE m.id_practicante = p.id_practicante AND m.tipo = \'cobro\' AND m.monto > 0 AND ' + corte + ') ' +
    'ORDER BY u.nombre'
  );
  const [mes] = await base.query(
    'SELECT COALESCE(SUM(monto), 0) AS cobros FROM MOVIMIENTO ' +
    "WHERE tipo = 'cobro' AND fecha >= DATE_FORMAT(CURDATE(), '%Y-%m-01') " +
    "AND fecha < DATE_ADD(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 1 MONTH)"
  );
  const esperado = await montoEsperadoActivos();
  const [turnos] = await base.query(
    'SELECT t.id_turno, u.nombre AS entrenador, TIME_FORMAT(t.hora, \'%H:%i\') AS hora, t.tipo, t.cupo, ' +
    '(SELECT COUNT(*) FROM SOLICITUD s WHERE s.id_turno = t.id_turno AND s.estado IN (\'aceptada\', \'baja_pedida\')) AS aceptadas ' +
    'FROM TURNO t JOIN ENTRENADOR e ON e.id_entrenador = t.id_entrenador JOIN USUARIO u ON u.id_usuario = e.id_usuario ' +
    'WHERE t.dia = ? ORDER BY t.hora, u.nombre',
    [dia]
  );
  const [aceptados] = await base.query(
    'SELECT s.id_turno, s.id_practicante, u.nombre FROM SOLICITUD s JOIN TURNO t ON t.id_turno = s.id_turno ' +
    'JOIN PRACTICANTE p ON p.id_practicante = s.id_practicante JOIN USUARIO u ON u.id_usuario = p.id_usuario ' +
    'WHERE t.dia = ? AND s.estado IN (\'aceptada\', \'baja_pedida\') ORDER BY u.nombre',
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
  const cobros = Number(mes[0].cobros);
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
      '<tr><td>' + texto(fila.hora) + '</td><td>' + texto(fila.entrenador) + '</td><td>' + tipoDeTurno(fila.tipo) + '</td>' +
      '<td>' + (nombres || 'Nadie') + '</td><td>' + (lugares < 0 ? 0 : lugares) + '</td></tr>';
  }
  if (turnos.length === 0) filasHoy = '<tr><td colspan="5">Hoy no hay turnos.</td></tr>';
  const buscar = String(req.query.buscar || '').trim();
  const [existeChat] = chat > 0
    ? await base.query('SELECT id_usuario FROM USUARIO WHERE id_usuario = ? AND id_usuario <> ?', [chat, req.session.id_usuario])
    : [[]];
  const abierto = existeChat.length > 0 ? chat : 0;
  const conversacion = await bloqueConversacion(
    req.session.id_usuario,
    abierto,
    buscar,
    '/administrador/menu.html',
    '/administrador/mensaje',
    '/administrador/mensaje/borrar',
    {}
  );
  const contenido =
    '<h1>Inicio</h1>' +
    '<div class="cifras">' +
    '<div class="cifra"><strong>' + pesos(esperado) + '</strong><span>esperado</span></div>' +
    '<div class="cifra"><strong>' + pesos(cobros) + '</strong><span>cobrado</span></div>' +
    '<div class="cifra"><strong>' + deben.length + '</strong><span>deben la cuota</span></div>' +
    '<div class="cifra"><strong>' + pendientes[0].n + '</strong><span>pedidos pendientes</span></div>' +
    '</div>' +
    '<p id="aviso">' + texto(aviso) + '</p>' +
    '<h2>Deben la cuota</h2>' +
    '<table><thead><tr><th>Nombre</th><th>Estado</th></tr></thead><tbody id="lista-deben">' + filasDeben + '</tbody></table>' +
    '<h2>Clases de hoy</h2>' +
    '<p>Día: ' + texto(dia) + '.</p>' +
    '<table><thead><tr><th>Hora</th><th>Entrenador</th><th>Tipo</th><th>Aceptados</th><th>Lugares</th></tr></thead><tbody id="lista-clases-hoy">' + filasHoy + '</tbody></table>' +
    tablaRecuperaciones(recuperaciones) +
    conversacion;
  const pagina = fs.readFileSync(path.join(paginas, 'administrador', 'menu.html'), 'utf8');
  res.send(pagina.replace('<main id="tablero"></main>', '<main id="tablero">' + contenido + '</main>'));
}

// Arma el inicio del entrenador de la sesión. La conversación es el único canal de mensajes.
async function paginaMenuEntrenador(req, res, aviso, chat) {
  await borrarConsultasVencidas();
  await soltarHorariosFijos();
  const dia = diaDeHoy();
  const idEntrenador = await entrenadorDeSesion(req.session.id_usuario);
  let contenido = '<h1>Inicio</h1><p>Esta sesión no tiene entrenador.</p>';
  if (idEntrenador !== null) {
    const [turnos] = await base.query(
      'SELECT t.id_turno, TIME_FORMAT(t.hora, \'%H:%i\') AS hora, t.tipo, t.cupo, ' +
      '(SELECT COUNT(*) FROM SOLICITUD s WHERE s.id_turno = t.id_turno AND s.estado IN (\'aceptada\', \'baja_pedida\')) AS aceptadas ' +
      'FROM TURNO t WHERE t.id_entrenador = ? AND t.dia = ? ORDER BY t.hora',
      [idEntrenador, dia]
    );
    const [aceptados] = await base.query(
      'SELECT s.id_turno, s.id_practicante, u.nombre FROM SOLICITUD s JOIN TURNO t ON t.id_turno = s.id_turno ' +
      'JOIN PRACTICANTE p ON p.id_practicante = s.id_practicante JOIN USUARIO u ON u.id_usuario = p.id_usuario ' +
      'WHERE t.id_entrenador = ? AND t.dia = ? AND s.estado IN (\'aceptada\', \'baja_pedida\') ORDER BY t.hora, u.nombre',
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
    const [aCargo] = await base.query(
      'SELECT COUNT(*) AS n FROM PRACTICANTE WHERE id_entrenador = ?',
      [idEntrenador]
    );
    const [deben] = await base.query(
      'SELECT u.nombre FROM PRACTICANTE p JOIN USUARIO u ON u.id_usuario = p.id_usuario ' +
      'WHERE p.id_entrenador = ? AND NOT EXISTS (SELECT 1 FROM MOVIMIENTO m WHERE m.id_practicante = p.id_practicante ' +
      'AND m.tipo = \'cobro\' AND m.monto > 0 AND m.fecha >= DATE_FORMAT(CURDATE(), \'%Y-%m-01\') ' +
      'AND m.fecha < DATE_ADD(DATE_FORMAT(CURDATE(), \'%Y-%m-01\'), INTERVAL 1 MONTH)) ORDER BY u.nombre',
      [idEntrenador]
    );
    const [aCargoChat] = await base.query(
      'SELECT u.id_usuario, u.nombre FROM PRACTICANTE p JOIN USUARIO u ON u.id_usuario = p.id_usuario ' +
      'WHERE p.id_entrenador = ? ORDER BY u.nombre',
      [idEntrenador]
    );
    let filasHoy = '';
    for (const fila of turnos) {
      const gente = presentesHoy(aceptados, recuperaciones, fila.id_turno);
      const nombres = gente.map((nombre) => texto(nombre)).join(', ');
      const lugares = fila.cupo - gente.length;
      filasHoy +=
        '<tr><td>' + texto(fila.hora) + '</td><td>' + tipoDeTurno(fila.tipo) + '</td>' +
        '<td>' + (nombres || 'Nadie') + '</td><td>' + (lugares < 0 ? 0 : lugares) + '</td></tr>';
    }
    if (turnos.length === 0) filasHoy = '<tr><td colspan="4">Hoy no hay clases.</td></tr>';
    let filasPedidos = '';
    for (const fila of pedidos) {
      filasPedidos += '<tr><td>' + texto(fila.nombre) + '</td><td>' + texto(fila.dia) + ' ' + texto(fila.hora) + '</td></tr>';
    }
    if (pedidos.length === 0) filasPedidos = '<tr><td colspan="2">No hay pedidos pendientes.</td></tr>';
    const buscar = String(req.query.buscar || '').trim();
    const [existeChat] = chat > 0
      ? await base.query('SELECT id_usuario FROM USUARIO WHERE id_usuario = ? AND id_usuario <> ?', [chat, req.session.id_usuario])
      : [[]];
    const abierto = existeChat.length > 0 ? chat : 0;
    const conversacion = await bloqueConversacion(
      req.session.id_usuario,
      abierto,
      buscar,
      '/entrenador/menu.html',
      '/entrenador/mensaje',
      '/entrenador/mensaje/borrar',
      { sugeridos: aCargoChat }
    );
    let filasDeben = '';
    for (const fila of deben) filasDeben += '<tr><td>' + texto(fila.nombre) + '</td></tr>';
    if (deben.length === 0) filasDeben = '<tr><td>Nadie de este entrenador debe la cuota de este mes.</td></tr>';
    contenido =
      '<h1>Inicio</h1>' +
      '<div class="cifras">' +
      '<div class="cifra"><strong>' + turnos.length + '</strong><span>clases hoy</span></div>' +
      '<div class="cifra"><strong>' + aceptados.length + '</strong><span>practicantes hoy</span></div>' +
      '<div class="cifra"><strong>' + pedidos.length + '</strong><span>pedidos pendientes</span></div>' +
      '<div class="cifra"><strong>' + aCargo[0].n + '</strong><span>a cargo</span></div>' +
      '</div>' +
      '<p id="aviso">' + texto(aviso) + '</p>' +
      '<h2>Clases de hoy</h2>' +
      '<p>Día: ' + texto(dia) + '.</p>' +
      '<table><thead><tr><th>Hora</th><th>Tipo</th><th>Aceptados</th><th>Lugares</th></tr></thead><tbody id="lista-clases-hoy">' + filasHoy + '</tbody></table>' +
      tablaRecuperaciones(recuperaciones) +
      '<h2>Pedidos pendientes</h2>' +
      '<table><thead><tr><th>Practicante</th><th>Turno</th></tr></thead><tbody>' + filasPedidos + '</tbody></table>' +
      '<h2>Deben la cuota</h2>' +
      '<table><thead><tr><th>Nombre</th></tr></thead><tbody id="lista-deben-entrenador">' + filasDeben + '</tbody></table>' +
      conversacion;
  }
  const pagina = fs.readFileSync(path.join(paginas, 'entrenador', 'menu.html'), 'utf8');
  res.send(pagina.replace('<main id="tablero"></main>', '<main id="tablero">' + contenido + '</main>'));
}

// Arma el inicio del practicante de la sesión.
// No calcula calorías: la base no guarda el ejercicio hecho ni el gasto.
// La conversación es el único canal de mensajes con el entrenador y el resto.
async function paginaMenuPracticante(req, res, aviso, chat) {
  await borrarConsultasVencidas();
  await soltarHorariosFijos();
  const dia = diaDeHoy();
  const [persona] = await base.query(
    'SELECT p.id_practicante, up.nombre AS practicante, ue.id_usuario AS id_entrenador_usuario, ue.nombre AS entrenador, EXISTS (SELECT 1 FROM MOVIMIENTO m WHERE m.id_practicante = p.id_practicante ' +
    'AND m.tipo = \'cobro\' AND m.monto > 0 AND m.fecha >= DATE_FORMAT(CURDATE(), \'%Y-%m-01\') ' +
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
      'WHERE p.id_usuario = ? AND s.estado IN (\'aceptada\', \'baja_pedida\') ' +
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
    const buscar = String(req.query.buscar || '').trim();
    const [existeChat] = chat > 0
      ? await base.query('SELECT id_usuario FROM USUARIO WHERE id_usuario = ? AND id_usuario <> ?', [chat, req.session.id_usuario])
      : [[]];
    const abierto = existeChat.length > 0 ? chat : 0;
    const conversacion = await bloqueConversacion(
      req.session.id_usuario,
      abierto,
      buscar,
      '/practicante/menu.html',
      '/practicante/mensaje',
      '/practicante/mensaje/borrar',
      {
        sugeridos: [{
          id_usuario: persona[0].id_entrenador_usuario,
          nombre: persona[0].entrenador
        }]
      }
    );
    contenido =
      '<h1>Inicio</h1>' +
      '<div class="cifras">' +
      '<div class="cifra"><strong>' + pesos(persona[0].cuota_al_dia ? 0 : persona[0].adeudado) + '</strong><span>Debe</span></div>' +
      '<div class="cifra"><strong>' + hoy.length + '</strong><span>clases hoy</span></div>' +
      '<div class="cifra"><strong>' + turnos.length + '</strong><span>turnos aceptados</span></div>' +
      '<div class="cifra"><strong>' + ejercicios.length + '</strong><span>ejercicios de la rutina</span></div>' +
      '</div>' +
      '<p>Entrenador: ' + texto(persona[0].entrenador) + '.</p>' +
      '<p id="aviso">' + texto(aviso) + '</p>' +
      '<h2>Hoy</h2>' +
      '<table><thead><tr><th>Hora</th><th>Tipo</th><th>Entrenador</th></tr></thead><tbody id="lista-horarios-hoy">' + filasHoy + '</tbody></table>' +
      '<h2>Semana</h2>' +
      '<table><thead><tr><th>Día</th><th>Hora</th><th>Tipo</th><th>Entrenador</th><th>Hoy</th></tr></thead><tbody id="lista-horarios-semana">' + filasSemana + '</tbody></table>' +
      '<h2>Rutina asignada</h2>' +
      rutinaHtml +
      '<h2>Esta semana</h2>' +
      await semanaEntrenada(persona[0].id_practicante) +
      conversacion;
  }
  const pagina = fs.readFileSync(path.join(paginas, 'practicante', 'menu.html'), 'utf8');
  res.send(pagina.replace('<main id="tablero"></main>', '<main id="tablero">' + contenido + '</main>'));
}

// Guarda un mensaje del administrador. No toca la consulta del practicante.
// Devuelve nombres que coinciden con lo escrito para iniciar un chat.
app.get('/conversacion/buscar', async (req, res) => {
  if (!req.session || !req.session.id_usuario) {
    res.status(401).json({ personas: [] });
    return;
  }
  const q = String(req.query.q || '').trim();
  if (q === '') {
    res.json({ personas: [] });
    return;
  }
  try {
    const [filas] = await base.query(
      'SELECT id_usuario, nombre FROM USUARIO WHERE id_usuario <> ? AND nombre LIKE ? ORDER BY nombre LIMIT 20',
      [req.session.id_usuario, '%' + q + '%']
    );
    res.json({ personas: filas });
  } catch (error) {
    res.status(500).json({ personas: [] });
  }
});

app.post('/administrador/mensaje', async (req, res) => {
  await guardarMensaje(
    req,
    res,
    Number(req.body.id_usuario),
    String(req.body.texto || '').trim(),
    (aviso, id) => menuAdministrador(aviso, id)
  );
});

// Borra un mensaje de la conversación de este administrador.
app.post('/administrador/mensaje/borrar', async (req, res) => {
  await borrarMensaje(
    req,
    res,
    Number(req.body.id_mensaje),
    Number(req.body.id_usuario),
    (aviso, id) => menuAdministrador(aviso === 'borrada' ? 'borrada' : aviso, id)
  );
});

// Guarda un mensaje del entrenador en la conversación.
app.post('/entrenador/mensaje', async (req, res) => {
  await guardarMensaje(
    req,
    res,
    Number(req.body.id_usuario),
    String(req.body.texto || '').trim(),
    (aviso, id) => menuEntrenador(aviso === 'ajena' ? 'ajeno' : aviso, id)
  );
});

// Borra un mensaje de la conversación de este entrenador.
app.post('/entrenador/mensaje/borrar', async (req, res) => {
  await borrarMensaje(
    req,
    res,
    Number(req.body.id_mensaje),
    Number(req.body.id_usuario),
    (aviso, id) => menuEntrenador(
      aviso === 'ajena' ? 'ajeno' : (aviso === 'borrada' ? 'quitado' : aviso),
      id
    )
  );
});

// Guarda un mensaje del practicante en la conversación.
app.post('/practicante/mensaje', async (req, res) => {
  await guardarMensaje(
    req,
    res,
    Number(req.body.id_usuario),
    String(req.body.texto || '').trim(),
    (aviso, id) => menuPracticante(aviso, id)
  );
});

// Borra un mensaje de la conversación de este practicante.
app.post('/practicante/mensaje/borrar', async (req, res) => {
  await borrarMensaje(
    req,
    res,
    Number(req.body.id_mensaje),
    Number(req.body.id_usuario),
    (aviso, id) => menuPracticante(aviso, id)
  );
});

// La baja de consulta vieja vuelve al chat unificado.
app.post('/entrenador/consultas/borrar', async (req, res) => {
  res.redirect(303, menuEntrenador('quitado', Number(req.body.id_usuario) || 0));
});

// La baja de consulta vieja vuelve al chat unificado.
app.post('/practicante/consulta/borrar', async (req, res) => {
  res.redirect(303, menuPracticante('borrada', 0));
});

app.listen(puerto, () => {
  console.log('Atlas publica las páginas en http://localhost:' + puerto);
});