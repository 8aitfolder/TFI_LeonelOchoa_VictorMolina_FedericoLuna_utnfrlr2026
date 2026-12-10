// Respuestas de error de HTTP. El detalle queda en la consola del programa.

function noSePudoLeer(res, error) {
  if (error) console.error(error);
  res.status(500).send('<p>No se pudo leer la base.</p>');
}

function noSePudoGuardar(res, error) {
  if (error) console.error(error);
  res.status(500).send('<p>No se pudo guardar.</p>');
}

function noSePudoBorrar(res, error) {
  if (error) console.error(error);
  res.status(500).send('<p>No se pudo borrar.</p>');
}

module.exports = { noSePudoBorrar, noSePudoGuardar, noSePudoLeer };
