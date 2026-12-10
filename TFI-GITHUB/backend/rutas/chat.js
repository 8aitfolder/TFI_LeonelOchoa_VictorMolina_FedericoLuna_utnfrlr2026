// Chat: buscar persona, mandar o borrar mensaje, y las URLs viejas de consulta.
const rutas = require('express').Router();
const base = require('../config/base');
const { entrenadorDeSesion } = require('../comun/entrenador');
const { noSePudoBorrar, noSePudoGuardar } = require('../comun/errores');
const { parUsuarios } = require('../comun/parUsuarios');

// La consulta se escribe en el inicio. Esta dirección vuelve ahí.
rutas.get('/entrenador/consultas.html', (req, res) => {
  const aviso = ['guardada', 'falta', 'ajena'].includes(String(req.query.aviso || '')) ? req.query.aviso : '';
  res.redirect(303, '/entrenador/menu.html' + (aviso === '' ? '' : '?aviso=' + aviso));
});

// La pregunta se escribe en el inicio. Esta dirección vuelve ahí.
rutas.get('/practicante/consulta.html', (req, res) => {
  const aviso = ['enviada', 'invalida', 'sin_entrenador'].includes(String(req.query.aviso || '')) ? req.query.aviso : '';
  res.redirect(303, '/practicante/menu.html' + (aviso === '' ? '' : '?aviso=' + aviso));
});

// La consulta del practicante pasa al chat con su entrenador.
rutas.post('/practicante/consulta', async (req, res) => {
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
    noSePudoGuardar(res, error);
  }
});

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
    noSePudoGuardar(res, error);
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
    noSePudoBorrar(res, error);
  }
}

// La respuesta del entrenador pasa al chat. Solo a un practicante a su cargo.
rutas.post('/entrenador/consultas', async (req, res) => {
  const respuesta = String(req.body.respuesta || '').trim();
  const idPracticante = Number(req.body.id_practicante);
  let idUsuario = Number(req.body.id_usuario);
  if (respuesta === '' || respuesta.length > 255) {
    res.redirect(303, menuEntrenador('falta', idUsuario));
    return;
  }
  try {
    const idEntrenador = Number(await entrenadorDeSesion(req.session.id_usuario));
    if (!Number.isInteger(idEntrenador) || idEntrenador <= 0) {
      res.redirect(303, menuEntrenador('ajena', 0));
      return;
    }
    // Resuelve id_usuario solo desde un practicante de este entrenador.
    if ((!Number.isInteger(idUsuario) || idUsuario <= 0) && Number.isInteger(idPracticante) && idPracticante > 0) {
      const [persona] = await base.query(
        'SELECT id_usuario FROM PRACTICANTE WHERE id_practicante = ? AND id_entrenador = ?',
        [idPracticante, idEntrenador]
      );
      idUsuario = persona.length > 0 ? Number(persona[0].id_usuario) : 0;
    }
    // Exige que el destinatario sea practicante a cargo, venga de id_usuario o de id_practicante.
    const [aCargo] = await base.query(
      'SELECT id_usuario FROM PRACTICANTE WHERE id_usuario = ? AND id_entrenador = ?',
      [idUsuario, idEntrenador]
    );
    if (!Number.isInteger(idUsuario) || idUsuario <= 0 || aCargo.length === 0) {
      res.redirect(303, menuEntrenador('ajena', 0));
      return;
    }
    idUsuario = Number(aCargo[0].id_usuario);
    await guardarMensaje(
      req,
      res,
      idUsuario,
      respuesta,
      (aviso, id) => menuEntrenador(aviso === 'vacio' ? 'falta' : (aviso === 'enviado' ? 'guardada' : aviso), id)
    );
  } catch (error) {
    noSePudoGuardar(res, error);
  }
});

// Busca personas por nombre para abrir un chat.
rutas.get('/conversacion/buscar', async (req, res) => {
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
    console.error(error);
    res.status(500).json({ personas: [] });
  }
});

// Guarda un mensaje del administrador. No toca la consulta del practicante.
rutas.post('/administrador/mensaje', async (req, res) => {
  await guardarMensaje(
    req,
    res,
    Number(req.body.id_usuario),
    String(req.body.texto || '').trim(),
    (aviso, id) => menuAdministrador(aviso, id)
  );
});

// Borra un mensaje de la conversación de este administrador.
rutas.post('/administrador/mensaje/borrar', async (req, res) => {
  await borrarMensaje(
    req,
    res,
    Number(req.body.id_mensaje),
    Number(req.body.id_usuario),
    (aviso, id) => menuAdministrador(aviso === 'borrada' ? 'borrada' : aviso, id)
  );
});

// Guarda un mensaje del entrenador en la conversación.
rutas.post('/entrenador/mensaje', async (req, res) => {
  await guardarMensaje(
    req,
    res,
    Number(req.body.id_usuario),
    String(req.body.texto || '').trim(),
    (aviso, id) => menuEntrenador(aviso === 'ajena' ? 'ajeno' : aviso, id)
  );
});

// Borra un mensaje de la conversación de este entrenador.
rutas.post('/entrenador/mensaje/borrar', async (req, res) => {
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
rutas.post('/practicante/mensaje', async (req, res) => {
  await guardarMensaje(
    req,
    res,
    Number(req.body.id_usuario),
    String(req.body.texto || '').trim(),
    (aviso, id) => menuPracticante(aviso, id)
  );
});

// Borra un mensaje de la conversación de este practicante.
rutas.post('/practicante/mensaje/borrar', async (req, res) => {
  await borrarMensaje(
    req,
    res,
    Number(req.body.id_mensaje),
    Number(req.body.id_usuario),
    (aviso, id) => menuPracticante(aviso, id)
  );
});

// URL vieja: ya no borra filas; solo vuelve al chat del inicio.
rutas.post('/entrenador/consultas/borrar', async (req, res) => {
  res.redirect(303, menuEntrenador('quitado', Number(req.body.id_usuario) || 0));
});

// URL vieja: ya no borra filas; solo vuelve al chat del inicio.
rutas.post('/practicante/consulta/borrar', async (req, res) => {
  res.redirect(303, menuPracticante('borrada', 0));
});

module.exports = rutas;
