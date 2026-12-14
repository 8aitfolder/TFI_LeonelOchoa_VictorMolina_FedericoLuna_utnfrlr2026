// Lectura y escritura de MENSAJE y búsquedas de usuario para el chat.
const base = require('../config/base');

// Inserta un mensaje entre el par de usuarios.
async function insertarMensaje(idUsuarioA, idUsuarioB, idAutor, textoMensaje) {
  await base.query(
    'INSERT INTO MENSAJE (id_usuario_a, id_usuario_b, id_autor, texto) VALUES (?, ?, ?, ?)',
    [idUsuarioA, idUsuarioB, idAutor, textoMensaje]
  );
}

// Borra un mensaje si la sesión participa en la conversación. Devuelve filas afectadas.
async function borrarMensajeDeConversacion(idMensaje, idUsuario) {
  const [resultado] = await base.query(
    'DELETE FROM MENSAJE WHERE id_mensaje = ? AND (id_usuario_a = ? OR id_usuario_b = ?)',
    [idMensaje, idUsuario, idUsuario]
  );
  return resultado.affectedRows;
}

// True si ese usuario existe.
async function existeUsuario(idUsuario) {
  const [filas] = await base.query('SELECT id_usuario FROM USUARIO WHERE id_usuario = ?', [idUsuario]);
  return filas.length > 0;
}

// Busca personas por nombre, sin incluir a la sesión.
async function buscarUsuariosPorNombre(idSesion, texto) {
  const [filas] = await base.query(
    'SELECT id_usuario, nombre FROM USUARIO WHERE id_usuario <> ? AND nombre LIKE ? ORDER BY nombre LIMIT 20',
    [idSesion, '%' + texto + '%']
  );
  return filas;
}

// Lee el id_usuario del entrenador asignado al practicante de la sesión.
async function entrenadorUsuarioDePracticante(idUsuarioPracticante) {
  const [filas] = await base.query(
    'SELECT ue.id_usuario AS id_entrenador_usuario FROM PRACTICANTE p ' +
    'JOIN ENTRENADOR e ON e.id_entrenador = p.id_entrenador ' +
    'JOIN USUARIO ue ON ue.id_usuario = e.id_usuario WHERE p.id_usuario = ?',
    [idUsuarioPracticante]
  );
  return filas;
}

// Lee id_usuario de un practicante a cargo de ese entrenador.
async function usuarioDePracticanteACargo(idPracticante, idEntrenador) {
  const [filas] = await base.query(
    'SELECT id_usuario FROM PRACTICANTE WHERE id_practicante = ? AND id_entrenador = ?',
    [idPracticante, idEntrenador]
  );
  return filas;
}

// True si ese usuario es practicante a cargo del entrenador.
async function practicanteACargoPorUsuario(idUsuario, idEntrenador) {
  const [filas] = await base.query(
    'SELECT id_usuario FROM PRACTICANTE WHERE id_usuario = ? AND id_entrenador = ?',
    [idUsuario, idEntrenador]
  );
  return filas;
}

// Último mensaje de cada conversación donde participa la sesión.
async function listarConversacionesIniciadas(idSesion) {
  const [filas] = await base.query(
    'SELECT u.id_usuario, u.nombre, pares.id_ultimo, ult.fecha AS ultimo, ult.texto AS ultimo_texto, ult.id_autor AS ultimo_autor ' +
    'FROM (' +
    'SELECT IF(m.id_usuario_a = ?, m.id_usuario_b, m.id_usuario_a) AS id_otro, MAX(m.id_mensaje) AS id_ultimo ' +
    'FROM MENSAJE m WHERE m.id_usuario_a = ? OR m.id_usuario_b = ? GROUP BY id_otro' +
    ') pares ' +
    'JOIN MENSAJE ult ON ult.id_mensaje = pares.id_ultimo ' +
    'JOIN USUARIO u ON u.id_usuario = pares.id_otro',
    [idSesion, idSesion, idSesion]
  );
  return filas;
}

// Lee nombre de un usuario.
async function leerUsuario(idUsuario) {
  const [filas] = await base.query(
    'SELECT id_usuario, nombre FROM USUARIO WHERE id_usuario = ?',
    [idUsuario]
  );
  return filas;
}

// Lee los mensajes de un par, del más viejo al más nuevo.
async function listarMensajesDelPar(idUsuarioA, idUsuarioB) {
  const [filas] = await base.query(
    'SELECT m.id_mensaje, m.id_autor, m.texto, ua.nombre AS autor FROM MENSAJE m ' +
    'JOIN USUARIO ua ON ua.id_usuario = m.id_autor ' +
    'WHERE m.id_usuario_a = ? AND m.id_usuario_b = ? ORDER BY m.fecha ASC, m.id_mensaje ASC',
    [idUsuarioA, idUsuarioB]
  );
  return filas;
}

module.exports = {
  borrarMensajeDeConversacion,
  buscarUsuariosPorNombre,
  entrenadorUsuarioDePracticante,
  existeUsuario,
  insertarMensaje,
  leerUsuario,
  listarConversacionesIniciadas,
  listarMensajesDelPar,
  practicanteACargoPorUsuario,
  usuarioDePracticanteACargo
};
