-- Crea las tablas de Atlas y carga el primer administrador.
-- Sigue el DER del primer informe y las decisiones del apartado 3 de la bitácora.
-- dia corresponde a día del DER. contrasena corresponde a contraseña del DER.

CREATE DATABASE IF NOT EXISTS atlas
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_spanish_ci;

USE atlas;

-- Guarda a la persona que entra: nombre, correo, contraseña y rol.
CREATE TABLE USUARIO (
  id_usuario INT NOT NULL AUTO_INCREMENT,
  nombre VARCHAR(80) NOT NULL,
  correo VARCHAR(120) NOT NULL,
  contrasena VARCHAR(80) NOT NULL,
  rol ENUM('administrador', 'entrenador', 'practicante') NOT NULL,
  PRIMARY KEY (id_usuario),
  UNIQUE KEY correo_unico (correo)
);

-- Un entrenador es un usuario. No hay entrenador sin esa fila.
CREATE TABLE ENTRENADOR (
  id_entrenador INT NOT NULL AUTO_INCREMENT,
  id_usuario INT NOT NULL,
  PRIMARY KEY (id_entrenador),
  UNIQUE KEY usuario_entrenador (id_usuario),
  CONSTRAINT fk_entrenador_usuario
    FOREIGN KEY (id_usuario) REFERENCES USUARIO (id_usuario)
);

-- Un practicante es un usuario, a cargo de un entrenador.
-- cuota_al_dia queda en 1 cuando tiene un cobro mayor que 0 en el mes que se mira.
CREATE TABLE PRACTICANTE (
  id_practicante INT NOT NULL AUTO_INCREMENT,
  id_usuario INT NOT NULL,
  id_entrenador INT NOT NULL,
  estado ENUM('activo', 'inactivo') NOT NULL,
  cuota_al_dia TINYINT(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (id_practicante),
  UNIQUE KEY usuario_practicante (id_usuario),
  CONSTRAINT fk_practicante_usuario
    FOREIGN KEY (id_usuario) REFERENCES USUARIO (id_usuario),
  CONSTRAINT fk_practicante_entrenador
    FOREIGN KEY (id_entrenador) REFERENCES ENTRENADOR (id_entrenador)
);

-- Agenda del entrenador. tipo es libre o con entrenador.
-- El cupo es la cantidad de lugares. Lo ocupan las aceptadas y las bajas pedidas.
CREATE TABLE TURNO (
  id_turno INT NOT NULL AUTO_INCREMENT,
  id_entrenador INT NOT NULL,
  dia VARCHAR(12) NOT NULL,
  hora TIME NOT NULL,
  cupo INT NOT NULL,
  tipo ENUM('libre', 'con entrenador') NOT NULL,
  PRIMARY KEY (id_turno),
  CONSTRAINT fk_turno_entrenador
    FOREIGN KEY (id_entrenador) REFERENCES ENTRENADOR (id_entrenador)
);

-- Pedido de día y horario. Nace pendiente.
-- Aceptada ocupa cupo. Rechazada no. Si no hay lugar, sigue pendiente.
CREATE TABLE SOLICITUD (
  id_solicitud INT NOT NULL AUTO_INCREMENT,
  id_practicante INT NOT NULL,
  id_turno INT NOT NULL,
  -- baja_pedida: el practicante pidió salir del turno aceptado.
  estado ENUM('pendiente', 'aceptada', 'rechazada', 'baja_pedida') NOT NULL DEFAULT 'pendiente',
  PRIMARY KEY (id_solicitud),
  CONSTRAINT fk_solicitud_practicante
    FOREIGN KEY (id_practicante) REFERENCES PRACTICANTE (id_practicante),
  CONSTRAINT fk_solicitud_turno
    FOREIGN KEY (id_turno) REFERENCES TURNO (id_turno)
);

-- Ejercicio que crea el entrenador. Se guarda una vez y se vuelve a usar.
CREATE TABLE EJERCICIO (
  id_ejercicio INT NOT NULL AUTO_INCREMENT,
  id_entrenador INT NOT NULL,
  nombre VARCHAR(80) NOT NULL,
  detalle VARCHAR(255) NOT NULL,
  PRIMARY KEY (id_ejercicio),
  CONSTRAINT fk_ejercicio_entrenador
    FOREIGN KEY (id_entrenador) REFERENCES ENTRENADOR (id_entrenador)
);

-- Rutina del entrenador. No tiene practicante.
-- La alimentación y el descanso van en esta fila. No hay tabla de dieta.
CREATE TABLE RUTINA (
  id_rutina INT NOT NULL AUTO_INCREMENT,
  id_entrenador INT NOT NULL,
  nombre VARCHAR(80) NOT NULL,
  alimentacion VARCHAR(255) NOT NULL,
  descanso_cuidado VARCHAR(255) NOT NULL,
  PRIMARY KEY (id_rutina),
  CONSTRAINT fk_rutina_entrenador
    FOREIGN KEY (id_entrenador) REFERENCES ENTRENADOR (id_entrenador)
);

-- Ejercicios de una rutina, con orden, series y repeticiones.
CREATE TABLE RUTINA_EJERCICIO (
  id_rutina INT NOT NULL,
  id_ejercicio INT NOT NULL,
  orden INT NOT NULL,
  series INT NOT NULL,
  repeticiones INT NOT NULL,
  PRIMARY KEY (id_rutina, id_ejercicio),
  CONSTRAINT fk_rutina_ejercicio_rutina
    FOREIGN KEY (id_rutina) REFERENCES RUTINA (id_rutina),
  CONSTRAINT fk_rutina_ejercicio_ejercicio
    FOREIGN KEY (id_ejercicio) REFERENCES EJERCICIO (id_ejercicio)
);

-- La misma rutina queda asignada a varios practicantes, una fila por persona.
-- La pareja rutina-practicante no se repite. No se copia la rutina.
CREATE TABLE ASIGNACION (
  id_asignacion INT NOT NULL AUTO_INCREMENT,
  id_rutina INT NOT NULL,
  id_practicante INT NOT NULL,
  PRIMARY KEY (id_asignacion),
  UNIQUE KEY rutina_practicante (id_rutina, id_practicante),
  CONSTRAINT fk_asignacion_rutina
    FOREIGN KEY (id_rutina) REFERENCES RUTINA (id_rutina),
  CONSTRAINT fk_asignacion_practicante
    FOREIGN KEY (id_practicante) REFERENCES PRACTICANTE (id_practicante)
);

-- Pregunta del practicante y respuesta del entrenador, en la misma fila.
CREATE TABLE CONSULTA (
  id_consulta INT NOT NULL AUTO_INCREMENT,
  id_practicante INT NOT NULL,
  id_entrenador INT NOT NULL,
  pregunta VARCHAR(255) NOT NULL,
  respuesta VARCHAR(255) NULL,
  PRIMARY KEY (id_consulta),
  CONSTRAINT fk_consulta_practicante
    FOREIGN KEY (id_practicante) REFERENCES PRACTICANTE (id_practicante),
  CONSTRAINT fk_consulta_entrenador
    FOREIGN KEY (id_entrenador) REFERENCES ENTRENADOR (id_entrenador)
);

-- Cobro o pago. Lo registra un usuario administrador.
-- El cobro exige practicante y método de pago. El pago puede quedar sin practicante y el detalle va en el concepto.
CREATE TABLE MOVIMIENTO (
  id_movimiento INT NOT NULL AUTO_INCREMENT,
  id_usuario INT NOT NULL,
  id_practicante INT NULL,
  fecha DATE NOT NULL,
  concepto VARCHAR(160) NOT NULL,
  monto DECIMAL(10, 2) NOT NULL,
  metodo_pago ENUM('efectivo', 'transferencia', 'debito', 'credito', 'mercado pago') NULL,
  tipo ENUM('cobro', 'pago') NOT NULL,
  PRIMARY KEY (id_movimiento),
  CONSTRAINT fk_movimiento_usuario
    FOREIGN KEY (id_usuario) REFERENCES USUARIO (id_usuario),
  CONSTRAINT fk_movimiento_practicante
    FOREIGN KEY (id_practicante) REFERENCES PRACTICANTE (id_practicante),
  CONSTRAINT cobro_con_practicante CHECK (
    tipo = 'pago' OR id_practicante IS NOT NULL
  )
);

-- Primer administrador. Sin esta fila nadie puede entrar a crear al resto.
-- Correo: admin@atlas.local  Contraseña: atlas2026
INSERT INTO USUARIO (nombre, correo, contrasena, rol)
VALUES ('Administrador', 'admin@atlas.local', 'atlas2026', 'administrador');
