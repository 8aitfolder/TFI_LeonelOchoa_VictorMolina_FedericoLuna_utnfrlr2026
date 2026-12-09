// Normaliza el par de participantes que identifica una conversación.


// Ordena el par de usuarios para guardar el mensaje.
function parUsuarios(idUno, idDos) {
  const a = Number(idUno);
  const b = Number(idDos);
  return a < b ? [a, b] : [b, a];
}

module.exports = { parUsuarios };
