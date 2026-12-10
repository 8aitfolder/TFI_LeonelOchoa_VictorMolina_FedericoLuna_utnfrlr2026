-- Hasta qué mensaje abrió cada persona en cada conversación.
-- Para bases que ya tenían el esquema sin esta tabla. Se corre una vez.

CREATE TABLE IF NOT EXISTS CONVERSACION_VISTA (
  id_usuario INT NOT NULL,
  id_otro INT NOT NULL,
  id_mensaje_visto INT NOT NULL DEFAULT 0,
  PRIMARY KEY (id_usuario, id_otro),
  CONSTRAINT fk_conv_vista_usuario
    FOREIGN KEY (id_usuario) REFERENCES USUARIO (id_usuario),
  CONSTRAINT fk_conv_vista_otro
    FOREIGN KEY (id_otro) REFERENCES USUARIO (id_usuario),
  CONSTRAINT conv_vista_distintos CHECK (id_usuario <> id_otro)
);
