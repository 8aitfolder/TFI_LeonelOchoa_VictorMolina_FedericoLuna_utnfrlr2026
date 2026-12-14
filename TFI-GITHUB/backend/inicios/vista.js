// Reexporta los tableros de inicio de cada rol.
const { paginaMenuAdministrador } = require('./inicioAdministrador');
const { paginaMenuEntrenador } = require('./inicioEntrenador');
const { paginaMenuPracticante } = require('./inicioPracticante');

module.exports = {
  paginaMenuAdministrador,
  paginaMenuEntrenador,
  paginaMenuPracticante
};
