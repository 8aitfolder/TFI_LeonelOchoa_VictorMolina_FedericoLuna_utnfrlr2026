// Cierra el aviso de cuota adeudada a los 10 segundos o al pulsar Cerrar.
(function () {
  var caja = document.getElementById('aviso-cuota');
  if (!caja) return;
  var cerrado = false;
  function cerrar() {
    if (cerrado) return;
    cerrado = true;
    if (caja.parentNode) caja.remove();
  }
  var boton = caja.querySelector('.aviso-cuota-cerrar');
  if (boton) boton.addEventListener('click', cerrar);
  window.setTimeout(cerrar, 10000);
})();
