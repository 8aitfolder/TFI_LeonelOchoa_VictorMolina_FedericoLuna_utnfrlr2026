-- La solicitud aceptada puede pedir baja. El entrenador la acepta o la rechaza.
-- También puede dar de baja a un practicante de su clase.
-- Este script se corre una vez. Si el estado baja_pedida ya está, no hay que volver a correrlo.

ALTER TABLE SOLICITUD
  MODIFY estado ENUM('pendiente', 'aceptada', 'rechazada', 'baja_pedida') NOT NULL DEFAULT 'pendiente';
