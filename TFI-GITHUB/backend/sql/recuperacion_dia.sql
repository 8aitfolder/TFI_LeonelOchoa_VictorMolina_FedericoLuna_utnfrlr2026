-- El horario fijo sigue en SOLICITUD.
-- Esta fila anota un día: ese horario no se usa y se recupera otro más tarde, el mismo día.
-- Este script se corre una vez. Si la tabla ya está, no hay que volver a correrlo.

CREATE TABLE RECUPERACION (
  id_recuperacion INT NOT NULL AUTO_INCREMENT,
  id_practicante INT NOT NULL,
  id_turno INT NOT NULL,
  id_turno_recuperacion INT NOT NULL,
  fecha DATE NOT NULL,
  motivo VARCHAR(255) NOT NULL,
  PRIMARY KEY (id_recuperacion),
  UNIQUE KEY un_dia (id_practicante, id_turno, fecha),
  CONSTRAINT fk_recuperacion_practicante
    FOREIGN KEY (id_practicante) REFERENCES PRACTICANTE (id_practicante),
  CONSTRAINT fk_recuperacion_turno
    FOREIGN KEY (id_turno) REFERENCES TURNO (id_turno),
  CONSTRAINT fk_recuperacion_nueva
    FOREIGN KEY (id_turno_recuperacion) REFERENCES TURNO (id_turno)
);
