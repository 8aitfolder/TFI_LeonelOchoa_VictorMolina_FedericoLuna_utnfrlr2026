// Aceptar o rechazar pedidos y bajas. ACEPTACION_MANUAL cierra aceptar y rechazar.
const base = require('../config/base');
const { ACEPTACION_MANUAL } = require('../comun/aceptacion');
const { entrenadorDeSesion } = require('../comun/entrenador');
const {
  aceptarBajaPedida,
  contarCupoTurno,
  darBajaAceptada,
  hayCruceHora,
  leerPedidoParaAceptar,
  marcarAceptada,
  rechazarBajaPedida,
  rechazarPendiente
} = require('./consultas');

const DESTINO = '/entrenador/solicitudes.html?aviso=';

// True si el id de solicitud es un entero positivo.
function idSolicitudValido(valor) {
  const id = Number(valor);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// Pasa el pedido a aceptada si queda lugar. Si no, no cambia el estado.
async function aceptar(idUsuario, cuerpo) {
  if (!ACEPTACION_MANUAL) {
    return { redirigir: '/entrenador/solicitudes.html' };
  }
  const idSolicitud = idSolicitudValido(cuerpo.id_solicitud);
  const idEntrenador = await entrenadorDeSesion(idUsuario);
  if (idEntrenador === null || idSolicitud === null) {
    return { redirigir: DESTINO + 'ajena' };
  }
  if (cuerpo.confirmar !== 'si') {
    return { redirigir: '/entrenador/solicitudes.html?confirmar=' + idSolicitud + '&accion=aceptar' };
  }

  const conexion = await base.getConnection();
  try {
    await conexion.beginTransaction();
    const fila = await leerPedidoParaAceptar(conexion, idSolicitud, idEntrenador);
    if (fila.length === 0) {
      await conexion.rollback();
      return { redirigir: DESTINO + 'ajena' };
    }
    if (fila[0].estado === 'aceptada') {
      await conexion.rollback();
      return { redirigir: DESTINO + 'ya' };
    }
    if (fila[0].estado !== 'pendiente') {
      await conexion.rollback();
      return { redirigir: DESTINO + 'ajena' };
    }
    if (fila[0].ficha === 'inactivo') {
      await conexion.rollback();
      return { redirigir: DESTINO + 'inactivo' };
    }
    if (!fila[0].cuota) {
      await conexion.rollback();
      return { redirigir: DESTINO + 'sin_cuota' };
    }
    const aceptadas = await contarCupoTurno(conexion, fila[0].id_turno);
    if (aceptadas >= fila[0].cupo) {
      await conexion.rollback();
      return { redirigir: DESTINO + 'lleno' };
    }
    if (await hayCruceHora(conexion, fila[0].id_practicante, fila[0].dia, fila[0].hora, idSolicitud)) {
      await conexion.rollback();
      return { redirigir: DESTINO + 'ocupada' };
    }
    await marcarAceptada(conexion, idSolicitud);
    await conexion.commit();
    return { redirigir: DESTINO + 'aceptada' };
  } catch (error) {
    await conexion.rollback();
    throw error;
  } finally {
    conexion.release();
  }
}

// Rechaza un pedido pendiente. No toca una aceptada ni una baja pedida.
async function rechazar(idUsuario, cuerpo) {
  if (!ACEPTACION_MANUAL) {
    return { redirigir: '/entrenador/solicitudes.html' };
  }
  const idSolicitud = idSolicitudValido(cuerpo.id_solicitud);
  const idEntrenador = await entrenadorDeSesion(idUsuario);
  if (idEntrenador === null || idSolicitud === null) {
    return { redirigir: DESTINO + 'ajena' };
  }
  if (cuerpo.confirmar !== 'si') {
    return { redirigir: '/entrenador/solicitudes.html?confirmar=' + idSolicitud + '&accion=rechazar' };
  }
  const afectadas = await rechazarPendiente(idSolicitud, idEntrenador);
  return { redirigir: DESTINO + (afectadas === 0 ? 'ajena' : 'rechazada') };
}

// Acepta la baja pedida por el practicante. El lugar queda libre.
async function aceptarBaja(idUsuario, cuerpo) {
  const idSolicitud = idSolicitudValido(cuerpo.id_solicitud);
  const idEntrenador = await entrenadorDeSesion(idUsuario);
  if (idEntrenador === null || idSolicitud === null) {
    return { redirigir: DESTINO + 'ajena' };
  }
  if (cuerpo.confirmar !== 'si') {
    return { redirigir: '/entrenador/solicitudes.html?confirmar=' + idSolicitud + '&accion=aceptar_baja' };
  }
  const afectadas = await aceptarBajaPedida(idSolicitud, idEntrenador);
  return { redirigir: DESTINO + (afectadas === 0 ? 'ajena' : 'baja_ok') };
}

// Rechaza la baja pedida. El practicante sigue en la clase.
async function rechazarBaja(idUsuario, cuerpo) {
  const idSolicitud = idSolicitudValido(cuerpo.id_solicitud);
  const idEntrenador = await entrenadorDeSesion(idUsuario);
  if (idEntrenador === null || idSolicitud === null) {
    return { redirigir: DESTINO + 'ajena' };
  }
  if (cuerpo.confirmar !== 'si') {
    return { redirigir: '/entrenador/solicitudes.html?confirmar=' + idSolicitud + '&accion=rechazar_baja' };
  }
  const afectadas = await rechazarBajaPedida(idSolicitud, idEntrenador);
  return { redirigir: DESTINO + (afectadas === 0 ? 'ajena' : 'baja_no') };
}

// Da de baja a un practicante de la clase. Pide confirmación.
async function darBaja(idUsuario, cuerpo) {
  const idSolicitud = idSolicitudValido(cuerpo.id_solicitud);
  const idEntrenador = await entrenadorDeSesion(idUsuario);
  if (idEntrenador === null || idSolicitud === null) {
    return { redirigir: DESTINO + 'ajena' };
  }
  if (cuerpo.confirmar !== 'si') {
    return { redirigir: '/entrenador/solicitudes.html?confirmar=' + idSolicitud + '&accion=dar_baja' };
  }
  const afectadas = await darBajaAceptada(idSolicitud, idEntrenador);
  return { redirigir: DESTINO + (afectadas === 0 ? 'ajena' : 'dada_baja') };
}

module.exports = {
  aceptar,
  aceptarBaja,
  darBaja,
  rechazar,
  rechazarBaja
};
