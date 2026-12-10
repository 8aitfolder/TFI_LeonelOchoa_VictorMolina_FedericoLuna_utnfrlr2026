// Guarda en la base hasta qué mensaje abrió cada persona en una conversación.
const base = require('../config/base');

let tablaLista = false;

// Crea la tabla si la base arrancó sin el script nuevo.
async function asegurarTabla() {
  if (tablaLista) return;
  await base.query(
    'CREATE TABLE IF NOT EXISTS CONVERSACION_VISTA (' +
    'id_usuario INT NOT NULL, ' +
    'id_otro INT NOT NULL, ' +
    'id_mensaje_visto INT NOT NULL DEFAULT 0, ' +
    'PRIMARY KEY (id_usuario, id_otro)' +
    ')'
  );
  tablaLista = true;
}

// Mapa id_otro -> id_mensaje_visto para la sesión.
async function leidosDe(idUsuario) {
  await asegurarTabla();
  const [filas] = await base.query(
    'SELECT id_otro, id_mensaje_visto FROM CONVERSACION_VISTA WHERE id_usuario = ?',
    [idUsuario]
  );
  const mapa = Object.create(null);
  for (const fila of filas) {
    mapa[String(fila.id_otro)] = Number(fila.id_mensaje_visto) || 0;
  }
  return mapa;
}

// Marca la conversación como leída hasta ese mensaje.
async function marcarLeido(idUsuario, idOtro, idMensajeVisto) {
  await asegurarTabla();
  const yo = Number(idUsuario);
  const otro = Number(idOtro);
  const visto = Number(idMensajeVisto) || 0;
  if (!Number.isInteger(yo) || yo <= 0 || !Number.isInteger(otro) || otro <= 0 || yo === otro) return;
  await base.query(
    'INSERT INTO CONVERSACION_VISTA (id_usuario, id_otro, id_mensaje_visto) VALUES (?, ?, ?) ' +
    'ON DUPLICATE KEY UPDATE id_mensaje_visto = GREATEST(id_mensaje_visto, VALUES(id_mensaje_visto))',
    [yo, otro, visto]
  );
}

module.exports = { leidosDe, marcarLeido };
