-- La conversación queda entre dos usuarios, sin importar el rol.
-- No es la consulta del practicante: esa sigue en CONSULTA.
-- Este script se corre una vez. Si la tabla ya tiene el par de usuarios, no hay que volver a correrlo.

-- Saca las claves viejas. El mensaje pasa a unir dos filas de USUARIO.
ALTER TABLE MENSAJE
  DROP FOREIGN KEY fk_mensaje_administrador,
  DROP FOREIGN KEY fk_mensaje_entrenador;

ALTER TABLE MENSAJE
  ADD COLUMN id_usuario_a INT NULL AFTER id_mensaje,
  ADD COLUMN id_usuario_b INT NULL AFTER id_usuario_a;

-- Pasa los mensajes ya guardados: el administrador y el usuario del entrenador.
UPDATE MENSAJE m
JOIN ENTRENADOR e ON e.id_entrenador = m.id_entrenador
SET
  m.id_usuario_a = LEAST(m.id_administrador, e.id_usuario),
  m.id_usuario_b = GREATEST(m.id_administrador, e.id_usuario);

ALTER TABLE MENSAJE
  DROP COLUMN id_administrador,
  DROP COLUMN id_entrenador;

ALTER TABLE MENSAJE
  MODIFY id_usuario_a INT NOT NULL,
  MODIFY id_usuario_b INT NOT NULL;

ALTER TABLE MENSAJE
  ADD CONSTRAINT fk_mensaje_usuario_a
    FOREIGN KEY (id_usuario_a) REFERENCES USUARIO (id_usuario),
  ADD CONSTRAINT fk_mensaje_usuario_b
    FOREIGN KEY (id_usuario_b) REFERENCES USUARIO (id_usuario),
  ADD CONSTRAINT mensaje_par_distinto CHECK (id_usuario_a < id_usuario_b);
