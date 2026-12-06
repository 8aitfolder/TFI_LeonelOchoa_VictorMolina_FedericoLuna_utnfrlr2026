-- Lo que el practicante entrenó. Se anota al terminar la hora.
-- La rutina asignada sale de su pantalla. Este script se corre una vez.

CREATE TABLE REGISTRO (
  id_registro INT NOT NULL AUTO_INCREMENT,
  id_practicante INT NOT NULL,
  fecha DATE NOT NULL,
  rutina VARCHAR(80) NOT NULL,
  ejercicio VARCHAR(80) NOT NULL,
  orden INT NOT NULL,
  series INT NOT NULL,
  repeticiones INT NOT NULL,
  PRIMARY KEY (id_registro),
  CONSTRAINT fk_registro_practicante
    FOREIGN KEY (id_practicante) REFERENCES PRACTICANTE (id_practicante)
);
