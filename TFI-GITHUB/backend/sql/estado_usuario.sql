-- Estado de la cuenta. La baja deja la fila; no borra a la persona.
-- Para bases que ya tenían USUARIO sin esta columna. Se corre una vez.

ALTER TABLE USUARIO
  ADD COLUMN estado ENUM('activo', 'inactivo') NOT NULL DEFAULT 'activo';
