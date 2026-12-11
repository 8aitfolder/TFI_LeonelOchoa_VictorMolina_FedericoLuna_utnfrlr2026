// Carga el entorno local, aplica las claves de ingreso y levanta el puerto 3000.
// Escucha en todas las interfaces para entrar desde la red local.
// Las pruebas usan app.js y no pasan por acá.
require('./config/entorno');
const app = require('./app');
const { aplicarIngresosDeEntorno } = require('./config/ingresos');
const { asegurarPerfilesLeonel } = require('./config/perfiles');
const os = require('os');
const puerto = 3000;

function direccionesLocales() {
  const redes = os.networkInterfaces();
  const lista = [];
  for (const nombre of Object.keys(redes)) {
    for (const dato of redes[nombre] || []) {
      if (dato.family === 'IPv4' && !dato.internal && !dato.address.startsWith('192.168.208.')) {
        lista.push(dato.address);
      }
    }
  }
  return lista;
}

aplicarIngresosDeEntorno()
  .then(() => asegurarPerfilesLeonel())
  .catch(() => {})
  .finally(() => {
    app.listen(puerto, '0.0.0.0', () => {
      console.log('Atlas publica las páginas en http://localhost:' + puerto);
      for (const ip of direccionesLocales()) {
        console.log('En la red local: http://' + ip + ':' + puerto);
      }
    });
  });
