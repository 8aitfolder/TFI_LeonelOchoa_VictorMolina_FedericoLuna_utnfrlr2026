-- Conversación entre dos usuarios. No importa el rol.
-- Es el único canal de mensajes. La tabla CONSULTA del DER queda; las filas pasan al chat.
-- Este script se corre una vez. Si la tabla ya está, no hay que volver a correrlo.
-- Si la tabla vieja ya existía con administrador y entrenador, corre mensajes_entre_usuarios.sql.

CREATE TABLE MENSAJE (
  id_mensaje INT NOT NULL AUTO_INCREMENT,
  id_usuario_a INT NOT NULL,
  id_usuario_b INT NOT NULL,
  id_autor INT NOT NULL,
  texto VARCHAR(255) NOT NULL,
  fecha DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id_mensaje),
  CONSTRAINT fk_mensaje_usuario_a
    FOREIGN KEY (id_usuario_a) REFERENCES USUARIO (id_usuario),
  CONSTRAINT fk_mensaje_usuario_b
    FOREIGN KEY (id_usuario_b) REFERENCES USUARIO (id_usuario),
  CONSTRAINT fk_mensaje_autor
    FOREIGN KEY (id_autor) REFERENCES USUARIO (id_usuario),
  CONSTRAINT mensaje_par_distinto CHECK (id_usuario_a < id_usuario_b)
);
