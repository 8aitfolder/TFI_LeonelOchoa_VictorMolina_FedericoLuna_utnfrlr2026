// Los dos ids del chat siempre en el mismo orden, para no duplicar conversaciones.


// El menor id va primero; así la fila de MENSAJE queda igual aunque cambie quién escribe.
function parUsuarios(idUno, idDos) {
  const a = Number(idUno);
  const b = Number(idDos);
  return a < b ? [a, b] : [b, a];
}

module.exports = { parUsuarios };
