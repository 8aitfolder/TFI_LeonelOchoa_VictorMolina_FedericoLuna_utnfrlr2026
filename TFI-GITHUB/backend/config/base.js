// Una sola conexión a MySQL para todo el programa. Host, usuario, clave y base vienen del entorno.
const mysql = require('mysql2/promise');

module.exports = mysql.createPool({
  host: process.env.MYSQL_HOST || 'localhost',
  user: process.env.MYSQL_USER || 'root',
  password: process.env.MYSQL_PASSWORD || '',
  database: process.env.ATLAS_DB_NAME || 'atlas'
});
