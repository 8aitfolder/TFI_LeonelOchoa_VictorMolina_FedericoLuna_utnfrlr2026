// Publica Atlas; las pruebas pueden cargar la misma aplicación sin ocupar el puerto del gimnasio.
const app = require('./app');
const puerto = 3000;

app.listen(puerto, () => {
  console.log('Atlas publica las páginas en http://localhost:' + puerto);
});
