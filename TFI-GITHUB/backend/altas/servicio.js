// Validaciones y guardado del alta. Devuelve { redirect } o { error }.
const {
  insertarAdministrador,
  insertarEntrenador,
  insertarPracticante
} = require('./consultas');

// Arma la URL de vuelta al alta con el aviso y el rol.
function destinoAlta(aviso, rol) {
  let destino = '/administrador/alta.html?aviso=' + encodeURIComponent(aviso);
  if (rol) destino += '&rol=' + encodeURIComponent(rol);
  return destino;
}

// Valida el cuerpo y crea administrador, entrenador o practicante.
async function guardarAlta(cuerpo) {
  const rol = String(cuerpo.rol || '');
  const nombre = String(cuerpo.nombre || '').trim();
  const correo = String(cuerpo.correo || '').trim();
  const contrasena = String(cuerpo.contrasena || '');
  if (rol !== 'administrador' && rol !== 'entrenador' && rol !== 'practicante') {
    return { redirect: destinoAlta('tipo', '') };
  }
  if (nombre === '' || correo === '' || contrasena === '') {
    return { redirect: destinoAlta('falta', rol) };
  }
  if (rol === 'administrador') {
    try {
      await insertarAdministrador(nombre, correo, contrasena);
      return { redirect: destinoAlta('guardado', rol) };
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') {
        return { redirect: destinoAlta('correo', rol) };
      }
      return { error };
    }
  }
  if (rol === 'entrenador') {
    try {
      await insertarEntrenador(nombre, correo, contrasena);
      return { redirect: destinoAlta('guardado', rol) };
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') {
        return { redirect: destinoAlta('correo', rol) };
      }
      return { error };
    }
  }
  const estado = String(cuerpo.estado || '');
  if (estado !== 'activo' && estado !== 'inactivo') {
    return { redirect: destinoAlta('estado', rol) };
  }
  try {
    await insertarPracticante(nombre, correo, contrasena, estado);
    return { redirect: destinoAlta('guardado', rol) };
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return { redirect: destinoAlta('correo', rol) };
    }
    return { error };
  }
}

module.exports = { destinoAlta, guardarAlta };
