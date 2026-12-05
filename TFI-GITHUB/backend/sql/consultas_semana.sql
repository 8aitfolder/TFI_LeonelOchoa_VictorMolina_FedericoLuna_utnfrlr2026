-- La consulta guarda el momento en que se escribió.
-- Al cumplir siete días, el programa la borra cuando se abre el inicio.
-- Este script se corre una vez. Si la columna ya está, no hay que volver a correrlo.

ALTER TABLE CONSULTA
  ADD COLUMN fecha DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP;
