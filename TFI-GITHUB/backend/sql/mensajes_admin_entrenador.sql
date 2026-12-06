-- Conversación entre un administrador y un entrenador.
-- No es la consulta del practicante: esa sigue en CONSULTA.
-- Este script se corre una vez. Si la tabla ya está, no hay que volver a correrlo.

CREATE TABLE MENSAJE (
  id_mensaje INT NOT NULL AUTO_INCREMENT,
  id_administrador INT NOT NULL,
  id_entrenador INT NOT NULL,
  id_autor INT NOT NULL,
  texto VARCHAR(255) NOT NULL,
  fecha DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id_mensaje),
  CONSTRAINT fk_mensaje_administrador
    FOREIGN KEY (id_administrador) REFERENCES USUARIO (id_usuario),
  CONSTRAINT fk_mensaje_entrenador
    FOREIGN KEY (id_entrenador) REFERENCES ENTRENADOR (id_entrenador),
  CONSTRAINT fk_mensaje_autor
    FOREIGN KEY (id_autor) REFERENCES USUARIO (id_usuario)
);
