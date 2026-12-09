// Borrado de horas del entrenador, con pedidos y recuperaciones juntos.
const base = require('../config/base');

// Saca esas horas del entrenador. Los pedidos y las recuperaciones de esas horas salen con ellas.
async function sacarTurnos(idEntrenador, dia, horas) {
  const conexion = await base.getConnection();
  try {
    await conexion.beginTransaction();
    const marcas = horas.map(() => '?').join(', ');
    const filtroDia = dia === 'todos' ? '' : ' AND dia = ?';
    const parametros = dia === 'todos' ? [idEntrenador, ...horas] : [idEntrenador, ...horas, dia];
    const [turnos] = await conexion.query(
      'SELECT id_turno FROM TURNO WHERE id_entrenador = ? AND TIME_FORMAT(hora, \'%H:%i\') IN (' + marcas + ')' + filtroDia + ' FOR UPDATE',
      parametros
    );
    const ids = turnos.map((fila) => fila.id_turno);
    if (ids.length === 0) {
      await conexion.rollback();
      return 0;
    }
    const lista = ids.map(() => '?').join(', ');
    await conexion.query(
      'DELETE FROM RECUPERACION WHERE id_turno IN (' + lista + ') OR id_turno_recuperacion IN (' + lista + ')',
      [...ids, ...ids]
    );
    await conexion.query('DELETE FROM SOLICITUD WHERE id_turno IN (' + lista + ')', ids);
    await conexion.query('DELETE FROM TURNO WHERE id_turno IN (' + lista + ')', ids);
    await conexion.commit();
    return ids.length;
  } catch (error) {
    await conexion.rollback();
    throw error;
  } finally {
    conexion.release();
  }
}

module.exports = { sacarTurnos };
