// Guardar o borrar mensaje y destinos de vuelta al menú de cada rol.
const { noSePudoBorrar, noSePudoGuardar } = require('../comun/errores');
const { entrenadorDeSesion } = require('../comun/entrenador');
const { parUsuarios } = require('../comun/parUsuarios');
const {
  borrarMensajeDeConversacion,
  buscarUsuariosPorNombre,
  entrenadorUsuarioDePracticante,
  existeUsuario,
  insertarMensaje,
  practicanteACargoPorUsuario,
  usuarioDePracticanteACargo
} = require('./consultas');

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
    if (!(await existeUsuario(idDestino))) {
      res.redirect(303, volver('ajena', 0));
      return;
    }
    const [a, b] = parUsuarios(req.session.id_usuario, idDestino);
    await insertarMensaje(a, b, req.session.id_usuario, textoMensaje);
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
    const afectadas = await borrarMensajeDeConversacion(idMensaje, req.session.id_usuario);
    res.redirect(303, volver(afectadas === 0 ? 'ajena' : 'borrada', idDestino));
  } catch (error) {
    noSePudoBorrar(res, error);
  }
}

// La consulta del practicante pasa al chat con su entrenador.
async function enviarConsultaPracticante(req, res) {
  const pregunta = String(req.body.pregunta || '').trim();
  if (pregunta === '' || pregunta.length > 255) {
    res.redirect(303, menuPracticante('invalida', 0));
    return;
  }
  try {
    const practicantes = await entrenadorUsuarioDePracticante(req.session.id_usuario);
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
}

// La respuesta del entrenador pasa al chat. Solo a un practicante a su cargo.
async function enviarConsultaEntrenador(req, res) {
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
      const persona = await usuarioDePracticanteACargo(idPracticante, idEntrenador);
      idUsuario = persona.length > 0 ? Number(persona[0].id_usuario) : 0;
    }
    // Exige que el destinatario sea practicante a cargo, venga de id_usuario o de id_practicante.
    const aCargo = await practicanteACargoPorUsuario(idUsuario, idEntrenador);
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
}

// Busca personas por nombre para abrir un chat. Devuelve { personas } o status.
async function buscarPersonas(idSesion, q) {
  const texto = String(q || '').trim();
  if (texto === '') {
    return { personas: [] };
  }
  const personas = await buscarUsuariosPorNombre(idSesion, texto);
  return { personas };
}

module.exports = {
  borrarMensaje,
  buscarPersonas,
  enviarConsultaEntrenador,
  enviarConsultaPracticante,
  guardarMensaje,
  menuAdministrador,
  menuEntrenador,
  menuPracticante
};
