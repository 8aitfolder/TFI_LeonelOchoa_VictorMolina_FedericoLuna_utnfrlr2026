// Reglas de la agenda: validar día, horas, cupo y tipo; guardar o sacar turnos.
const { entrenadorDeSesion } = require('../comun/entrenador');
const { diaPedido, horasPedidas } = require('../comun/horarios');
const { insertarTurnos, sacarTurnos } = require('./consultas');

const AVISOS = {
  sacado: 'Quedó sacado.',
  falta: 'Ese horario no está.',
  guardado: 'Quedó guardado.',
  parcial: 'Quedó guardado. Algunas horas ya estaban.',
  duplicado: 'Esas horas ya están en tu agenda.',
  elegi: 'Elegí al menos una hora.',
  invalido: 'Faltan día, horario, cupo o tipo.'
};

function avisoDeConsulta(valor) {
  return Object.hasOwn(AVISOS, valor) ? AVISOS[valor] : '';
}

function destinoAgenda(dia, aviso) {
  return '/entrenador/agenda.html?dia=' + encodeURIComponent(dia) + '&aviso=' + aviso;
}

// Valida el alta de horas. Sin tocar la base todavía.
function prepararGuardar(cuerpo) {
  const dia = diaPedido(cuerpo.dia);
  const cupo = Number(cuerpo.cupo);
  const tipo = String(cuerpo.tipo || '');
  const horas = horasPedidas(cuerpo.hora);
  if (!horas || horas.length === 0) {
    return { aviso: 'elegi', dia };
  }
  if (!Number.isInteger(cupo) || cupo < 1 || (tipo !== 'libre' && tipo !== 'con entrenador')) {
    return { aviso: 'invalido', dia };
  }
  return { dia, cupo, tipo, horas };
}

// Valida la baja de horas. Sin confirmar, deja los datos para pedir confirmación.
function prepararSacar(cuerpo) {
  const dia = diaPedido(cuerpo.dia);
  const horas = horasPedidas(cuerpo.sacar_hora);
  if (!horas || horas.length === 0) {
    return { aviso: 'elegi', dia };
  }
  if (cuerpo.confirmar !== 'si') {
    return { confirmar: true, dia, horas };
  }
  return { dia, horas };
}

// Guarda las horas marcadas del día. Otro entrenador puede guardar las mismas horas.
async function guardar(idUsuario, cuerpo) {
  const preparado = prepararGuardar(cuerpo);
  if (preparado.aviso) {
    return { redirigir: destinoAgenda(preparado.dia, preparado.aviso) };
  }

  const idEntrenador = await entrenadorDeSesion(idUsuario);
  if (idEntrenador === null) {
    return { redirigir: destinoAgenda(preparado.dia, 'invalido') };
  }

  const { pedidas, existentes } = await insertarTurnos(
    idEntrenador,
    preparado.dia,
    preparado.horas,
    preparado.cupo,
    preparado.tipo
  );
  const nuevas = pedidas - existentes;
  const aviso = nuevas === 0 ? 'duplicado' : (existentes === 0 ? 'guardado' : 'parcial');
  return { redirigir: destinoAgenda(preparado.dia, aviso) };
}

// Saca las horas marcadas del día. Sin confirmar, arma la pantalla de confirmación.
async function sacar(idUsuario, cuerpo) {
  const preparado = prepararSacar(cuerpo);
  if (preparado.aviso) {
    return { redirigir: destinoAgenda(preparado.dia, preparado.aviso) };
  }
  if (preparado.confirmar) {
    let consulta = '/entrenador/agenda.html?sacar=1&dia=' + encodeURIComponent(preparado.dia);
    for (const hora of preparado.horas) {
      consulta += '&sacar_hora=' + encodeURIComponent(hora);
    }
    return { redirigir: consulta + '#confirmar-sacar' };
  }

  const idEntrenador = await entrenadorDeSesion(idUsuario);
  if (idEntrenador === null) {
    return { redirigir: destinoAgenda(preparado.dia, 'invalido') };
  }

  const sacados = await sacarTurnos(idEntrenador, preparado.dia, preparado.horas);
  return { redirigir: destinoAgenda(preparado.dia, sacados === 0 ? 'falta' : 'sacado') };
}

module.exports = {
  avisoDeConsulta,
  guardar,
  sacar
};
