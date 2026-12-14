// Pedir turno (auto-aceptado), pedir baja y anotar la recuperación del día.
const base = require('../config/base');
const { diaDeHoy } = require('../comun/fechas');
const { diaPedido, idsDePedido } = require('../comun/horarios');
const {
  asignarEntrenadorSiNulo,
  contarCupoTurno,
  hayCruceHoraRecuperacion,
  hayPedidoVigente,
  hayRecuperacionHoy,
  insertarRecuperacion,
  insertarSolicitudAceptada,
  leerEstadoPedido,
  leerFijoParaRecuperacion,
  leerPracticanteConCuota,
  leerTurno,
  leerTurnoMasTarde,
  listarOcupadasPracticante,
  ocupacionRecuperacion,
  pedirBajaAceptada
} = require('./consultas');

// Arma la vuelta a horarios con día y aviso.
function destinoHorarios(dia, aviso) {
  return '/practicante/horarios.html?dia=' + encodeURIComponent(dia) + '&aviso=' + aviso;
}

// Guarda las solicitudes aceptadas del practicante de la sesión.
async function pedirHorarios(idUsuario, cuerpo) {
  const ids = idsDePedido(cuerpo && cuerpo.id_turno);
  const diaVuelta = diaPedido(cuerpo && cuerpo.dia);
  const destino = destinoHorarios(diaVuelta, '');

  if (ids === null) {
    return { redirigir: destino + 'invalido' };
  }
  if (ids.length === 0) {
    return { redirigir: destino + 'elegi' };
  }

  const conexion = await base.getConnection();
  try {
    await conexion.beginTransaction();
    const practicantes = await leerPracticanteConCuota(conexion, idUsuario);

    if (practicantes.length === 0) {
      await conexion.rollback();
      return { redirigir: destino + 'invalido' };
    }

    const practicante = practicantes[0];
    if (practicante.estado === 'inactivo') {
      await conexion.rollback();
      return { redirigir: destino + 'inactivo' };
    }
    if (!practicante.cuota) {
      await conexion.rollback();
      return { redirigir: destino + 'sin_cuota' };
    }

    const ocupadas = await listarOcupadasPracticante(conexion, practicante.id_practicante);
    const tomadas = new Set(ocupadas.map((fila) => fila.dia + '|' + fila.hora));
    let guardadas = 0;
    let falla = '';

    for (const idTurno of ids) {
      const turnos = await leerTurno(conexion, idTurno);
      if (turnos.length === 0) {
        if (falla === '') falla = 'invalido';
        continue;
      }

      // Una pendiente, aceptada o baja pedida no se vuelve a pedir. Una rechazada sí.
      if (await hayPedidoVigente(conexion, practicante.id_practicante, idTurno)) {
        if (falla === '') falla = 'duplicado';
        continue;
      }

      // La misma hora con otro entrenador no se puede pedir: no entrena en dos lugares a la vez.
      const clave = turnos[0].dia + '|' + turnos[0].hora;
      if (tomadas.has(clave)) {
        if (falla === '') falla = 'ocupado';
        continue;
      }

      // El turno queda bloqueado: el pedido que llega primero se queda el lugar.
      const aceptadas = await contarCupoTurno(conexion, idTurno);
      if (aceptadas >= Number(turnos[0].cupo)) {
        if (falla === '') falla = 'sin_lugar';
        continue;
      }

      await insertarSolicitudAceptada(conexion, practicante.id_practicante, idTurno);
      // Si todavía no tiene entrenador, queda el del horario que acaba de elegir.
      if (practicante.id_entrenador == null) {
        await asignarEntrenadorSiNulo(conexion, turnos[0].id_entrenador, practicante.id_practicante);
        practicante.id_entrenador = turnos[0].id_entrenador;
      }
      tomadas.add(clave);
      guardadas += 1;
    }

    await conexion.commit();
    let aviso = 'solicitado';
    if (guardadas === 0) aviso = falla || 'invalido';
    else if (guardadas < ids.length) aviso = 'parcial';
    else if (guardadas > 1) aviso = 'pedidos';
    return { redirigir: destino + aviso };
  } catch (error) {
    await conexion.rollback();
    throw error;
  } finally {
    conexion.release();
  }
}

// Pide la baja de un turno aceptado. El entrenador la acepta o la rechaza.
async function pedirBaja(idUsuario, cuerpo) {
  const idSolicitud = Number(cuerpo.id_solicitud);
  const diaVuelta = diaPedido(cuerpo && cuerpo.dia);
  const destino = destinoHorarios(diaVuelta, '');
  if (!Number.isInteger(idSolicitud) || idSolicitud <= 0) {
    return { redirigir: destino + 'invalido' };
  }
  if (cuerpo.confirmar !== 'si') {
    return {
      redirigir: '/practicante/horarios.html?dia=' + encodeURIComponent(diaVuelta) + '&confirmar_baja=' + idSolicitud
    };
  }
  const afectadas = await pedirBajaAceptada(idSolicitud, idUsuario);
  if (afectadas === 0) {
    const actual = await leerEstadoPedido(idSolicitud, idUsuario);
    if (actual.length > 0 && actual[0].estado === 'baja_pedida') {
      return { redirigir: destino + 'baja_ya' };
    }
    return { redirigir: destino + 'sin_aceptada' };
  }
  return { redirigir: destino + 'baja_pedida' };
}

// Guarda el cambio de hoy. El horario fijo queda aceptado.
async function guardarRecuperacion(idUsuario, cuerpo) {
  const idTurno = Number(cuerpo.id_turno);
  const idNuevo = Number(cuerpo.id_turno_recuperacion);
  const motivo = String(cuerpo.motivo || '').trim();
  const destino = '/practicante/horarios.html?aviso=';
  if (!Number.isInteger(idTurno) || idTurno <= 0 || !Number.isInteger(idNuevo) || idNuevo <= 0 || motivo === '' || motivo.length > 255) {
    return { redirigir: destino + 'invalido' };
  }
  const conexion = await base.getConnection();
  try {
    await conexion.beginTransaction();
    const fijo = await leerFijoParaRecuperacion(conexion, idTurno, idUsuario, diaDeHoy());
    if (fijo.length > 0 && fijo[0].estado === 'inactivo') {
      await conexion.rollback();
      return { redirigir: destino + 'inactivo' };
    }
    if (fijo.length === 0) {
      await conexion.rollback();
      return { redirigir: destino + 'invalido' };
    }
    if (await hayRecuperacionHoy(conexion, fijo[0].id_practicante, idTurno)) {
      await conexion.rollback();
      return { redirigir: destino + 'ya_hoy' };
    }
    const nuevo = await leerTurnoMasTarde(conexion, idNuevo, fijo[0].id_entrenador, fijo[0].dia, fijo[0].hora);
    if (nuevo.length === 0) {
      await conexion.rollback();
      return { redirigir: destino + 'sin_tarde' };
    }
    if (await hayCruceHoraRecuperacion(conexion, fijo[0].id_practicante, fijo[0].dia, nuevo[0].hora, idTurno)) {
      await conexion.rollback();
      return { redirigir: destino + 'ocupada' };
    }
    const ocupados = await ocupacionRecuperacion(conexion, idNuevo);
    if (ocupados >= nuevo[0].cupo) {
      await conexion.rollback();
      return { redirigir: destino + 'sin_lugar' };
    }
    await insertarRecuperacion(conexion, fijo[0].id_practicante, idTurno, idNuevo, motivo);
    await conexion.commit();
    return { redirigir: destino + 'recuperado' };
  } catch (error) {
    await conexion.rollback();
    throw error;
  } finally {
    conexion.release();
  }
}

module.exports = {
  guardarRecuperacion,
  pedirBaja,
  pedirHorarios
};
