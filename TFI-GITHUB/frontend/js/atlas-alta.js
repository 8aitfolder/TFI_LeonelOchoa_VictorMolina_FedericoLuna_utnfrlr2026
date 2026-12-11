// Cierra el aviso de usuario creado a los 5 segundos o al pulsar Cerrar.
(function () {
  var caja = document.getElementById('aviso-alta');
  if (!caja) return;
  var cerrado = false;
  function cerrar() {
    if (cerrado) return;
    cerrado = true;
    if (caja.parentNode) caja.remove();
  }
  var boton = caja.querySelector('.aviso-alta-cerrar');
  if (boton) boton.addEventListener('click', cerrar);
  window.setTimeout(cerrar, 5000);
})();
