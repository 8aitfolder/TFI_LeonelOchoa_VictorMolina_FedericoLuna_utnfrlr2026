// Formulario de alta y lista de entrenadores para el practicante.
const base = require('../config/base');
const fs = require('fs');
const paginas = require('../config/paginas');
const path = require('path');
const { texto } = require('../comun/html');

// Arma el alta unificado con los entrenadores y el aviso.
async function paginaAlta(res, aviso, rolElegido) {
  const [entrenadores] = await base.query(
    'SELECT e.id_entrenador, u.nombre FROM ENTRENADOR e JOIN USUARIO u ON u.id_usuario = e.id_usuario WHERE u.estado = \'activo\' ORDER BY u.nombre'
  );
  let opciones = '';
  for (const fila of entrenadores) {
    opciones += '<option value="' + fila.id_entrenador + '">' + texto(fila.nombre) + '</option>';
  }
  let pagina = fs.readFileSync(path.join(paginas, 'administrador', 'alta.html'), 'utf8');
  pagina = pagina.replace(
    '<option value="">Elegir entrenador</option>',
    '<option value="">Elegir entrenador</option>' + opciones
  );
  const rol = String(rolElegido || '');
  if (rol === 'administrador' || rol === 'entrenador' || rol === 'practicante') {
    pagina = pagina.replace(
      '<option value="' + rol + '">' + rol + '</option>',
      '<option value="' + rol + '" selected>' + rol + '</option>'
    );
  }
  if (aviso === '' && entrenadores.length === 0 && rol === 'practicante') {
    aviso = 'No hay entrenadores para elegir.';
  }
  res.send(pagina.replace(
    '<p id="aviso"></p>',
    '<p id="aviso">' + texto(aviso) + '</p>'
  ));
}

module.exports = { paginaAlta };
