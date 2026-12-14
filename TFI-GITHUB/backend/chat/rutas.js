// Direcciones de chat, consulta y búsqueda. Las reglas viven en servicio.js.
const {
  borrarMensaje,
  buscarPersonas,
  enviarConsultaEntrenador,
  enviarConsultaPracticante,
  guardarMensaje,
  menuAdministrador,
  menuEntrenador,
  menuPracticante
} = require('./servicio');

// Rutas GET/POST del chat y de las URLs viejas de consulta.
function registrarChat(app) {
  // La consulta se escribe en el inicio. Esta dirección vuelve ahí.
  app.get('/entrenador/consultas.html', (req, res) => {
    const aviso = ['guardada', 'falta', 'ajena'].includes(String(req.query.aviso || '')) ? req.query.aviso : '';
    res.redirect(303, '/entrenador/menu.html' + (aviso === '' ? '' : '?aviso=' + aviso));
  });

  // La pregunta se escribe en el inicio. Esta dirección vuelve ahí.
  app.get('/practicante/consulta.html', (req, res) => {
    const aviso = ['enviada', 'invalida', 'sin_entrenador'].includes(String(req.query.aviso || '')) ? req.query.aviso : '';
    res.redirect(303, '/practicante/menu.html' + (aviso === '' ? '' : '?aviso=' + aviso));
  });

  // La consulta del practicante pasa al chat con su entrenador.
  app.post('/practicante/consulta', async (req, res) => {
    await enviarConsultaPracticante(req, res);
  });

  // La respuesta del entrenador pasa al chat. Solo a un practicante a su cargo.
  app.post('/entrenador/consultas', async (req, res) => {
    await enviarConsultaEntrenador(req, res);
  });

  // Busca personas por nombre para abrir un chat.
  app.get('/conversacion/buscar', async (req, res) => {
    if (!req.session || !req.session.id_usuario) {
      res.status(401).json({ personas: [] });
      return;
    }
    try {
      const resultado = await buscarPersonas(req.session.id_usuario, req.query.q);
      res.json(resultado);
    } catch (error) {
      console.error(error);
      res.status(500).json({ personas: [] });
    }
  });

  // Guarda un mensaje del administrador. No toca la consulta del practicante.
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

  // URL vieja: ya no borra filas; solo vuelve al chat del inicio.
  app.post('/entrenador/consultas/borrar', async (req, res) => {
    res.redirect(303, menuEntrenador('quitado', Number(req.body.id_usuario) || 0));
  });

  // URL vieja: ya no borra filas; solo vuelve al chat del inicio.
  app.post('/practicante/consulta/borrar', async (req, res) => {
    res.redirect(303, menuPracticante('borrada', 0));
  });
}

module.exports = registrarChat;
