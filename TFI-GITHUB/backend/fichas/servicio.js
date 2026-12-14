// Reglas de fichas: activar o dar de baja, y sacar horas de un entrenador.
const { diaPedido, horasPedidas } = require('../comun/horarios');
const { sacarTurnos } = require('../servicios/agenda');
const { soltarHorariosFijos } = require('../servicios/mantenimiento');
const {
  actualizarEstadoPracticante,
  actualizarEstadoUsuario,
  contarAdminsActivos,
  existeEntrenador,
  leerUsuarioCuenta
} = require('./consultas');

// Pasa la ficha del practicante a activa o inactiva. Al dar de baja, suelta horarios fijos.
async function cambiarEstadoPracticante(cuerpo) {
  const idPracticante = Number(cuerpo.id_practicante);
  const estado = String(cuerpo.estado || '');
  const destino = '/administrador/fichas.html?ver=practicantes&aviso=';
  if (!Number.isInteger(idPracticante) || idPracticante <= 0 || (estado !== 'activo' && estado !== 'inactivo')) {
    return { redirigir: '/administrador/fichas.html?ver=practicantes' };
  }
  const afectadas = await actualizarEstadoPracticante(idPracticante, estado);
  if (afectadas === 0) {
    return { redirigir: '/administrador/fichas.html?ver=practicantes' };
  }
  await soltarHorariosFijos();
  return { redirigir: destino + (estado === 'inactivo' ? 'baja' : 'alta') };
}

// Deja inactiva o vuelve a activar la cuenta de un entrenador o de un administrador.
async function cambiarEstadoCuenta(cuerpo, idUsuarioSesion) {
  const idUsuario = Number(cuerpo.id_usuario);
  const estado = String(cuerpo.estado || '');
  const ver = String(cuerpo.ver || '') === 'administradores' ? 'administradores' : 'entrenadores';
  const destino = '/administrador/fichas.html?ver=' + ver + '&aviso=';
  if (!Number.isInteger(idUsuario) || idUsuario <= 0 || (estado !== 'activo' && estado !== 'inactivo')) {
    return { redirigir: '/administrador/fichas.html?ver=' + ver };
  }
  const filas = await leerUsuarioCuenta(idUsuario);
  if (filas.length === 0 || (filas[0].rol !== 'entrenador' && filas[0].rol !== 'administrador')) {
    return { redirigir: destino + 'falta_cuenta' };
  }
  if (estado === 'inactivo' && idUsuario === Number(idUsuarioSesion)) {
    return { redirigir: destino + 'propia' };
  }
  if (estado === 'inactivo' && filas[0].rol === 'administrador' && filas[0].estado === 'activo') {
    if ((await contarAdminsActivos()) <= 1) {
      return { redirigir: destino + 'ultimo' };
    }
  }
  await actualizarEstadoUsuario(idUsuario, estado);
  return { redirigir: destino + (estado === 'inactivo' ? 'baja' : 'alta') };
}

// Quita horas de la agenda de un entrenador. Sin confirmar, pide la confirmación.
async function sacarTurnoFicha(cuerpo) {
  const idEntrenador = Number(cuerpo.id_entrenador);
  const dia = diaPedido(cuerpo.dia);
  const horas = horasPedidas(cuerpo.sacar_hora);
  const baseDestino = '/administrador/fichas.html?ver=entrenadores&id_entrenador=' +
    encodeURIComponent(String(idEntrenador)) + '&dia=' + encodeURIComponent(dia);
  if (!Number.isInteger(idEntrenador) || idEntrenador <= 0 || !horas || horas.length === 0) {
    return { redirigir: baseDestino + '&aviso=elegi' };
  }
  if (cuerpo.confirmar !== 'si') {
    let consulta = baseDestino + '&sacar=1';
    for (const hora of horas) consulta += '&sacar_hora=' + encodeURIComponent(hora);
    return { redirigir: consulta + '#confirmar-sacar' };
  }
  if (!(await existeEntrenador(idEntrenador))) {
    return { redirigir: '/administrador/fichas.html?ver=entrenadores' };
  }
  const sacados = await sacarTurnos(idEntrenador, dia, horas);
  return { redirigir: baseDestino + '&aviso=' + (sacados === 0 ? 'falta' : 'sacado') };
}

module.exports = {
  cambiarEstadoCuenta,
  cambiarEstadoPracticante,
  sacarTurnoFicha
};
