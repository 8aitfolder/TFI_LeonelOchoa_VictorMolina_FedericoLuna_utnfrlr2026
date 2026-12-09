// Levanta el puerto 3000. Las pruebas usan app.js y no pasan por acá.
const app = require('./app');
const puerto = 3000;

app.listen(puerto, () => {
  console.log('Atlas publica las páginas en http://localhost:' + puerto);
});
