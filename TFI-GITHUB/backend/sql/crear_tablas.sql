-- Crea las tablas de Atlas y carga el primer administrador y la lista común de ejercicios.
-- Esquema final: DER del primer informe, decisiones del apartado 3 de la bitácora y lo que el programa ya usa.
-- dia corresponde a día del DER. contrasena corresponde a contraseña del DER.
-- Se corre en una base nueva. En una base ya cargada no se vuelve a correr.
-- Los scripts sueltos quedan para bases que arrancaron con el esquema viejo.
-- mensajes_entre_usuarios.sql no entra aquí: solo pasa la tabla MENSAJE vieja de administrador y entrenador.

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
  estado ENUM('activo', 'inactivo') NOT NULL DEFAULT 'activo',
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

-- Un practicante es un usuario. El entrenador a cargo puede quedar vacío al inscribirse.
-- cuota_al_dia queda en 1 cuando tiene un cobro mayor que 0 en el mes que se mira.
CREATE TABLE PRACTICANTE (
  id_practicante INT NOT NULL AUTO_INCREMENT,
  id_usuario INT NOT NULL,
  id_entrenador INT NULL,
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
-- baja_pedida: el practicante pidió salir del turno aceptado.
CREATE TABLE SOLICITUD (
  id_solicitud INT NOT NULL AUTO_INCREMENT,
  id_practicante INT NOT NULL,
  id_turno INT NOT NULL,
  estado ENUM('pendiente', 'aceptada', 'rechazada', 'baja_pedida') NOT NULL DEFAULT 'pendiente',
  PRIMARY KEY (id_solicitud),
  CONSTRAINT fk_solicitud_practicante
    FOREIGN KEY (id_practicante) REFERENCES PRACTICANTE (id_practicante),
  CONSTRAINT fk_solicitud_turno
    FOREIGN KEY (id_turno) REFERENCES TURNO (id_turno)
);

-- Ejercicio del entrenador o de la lista común.
-- Sin id_entrenador queda común: cualquier entrenador puede sumarlo a su rutina.
CREATE TABLE EJERCICIO (
  id_ejercicio INT NOT NULL AUTO_INCREMENT,
  id_entrenador INT NULL,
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
-- fecha: al cumplir siete días, el programa la pasa al chat o la borra.
CREATE TABLE CONSULTA (
  id_consulta INT NOT NULL AUTO_INCREMENT,
  id_practicante INT NOT NULL,
  id_entrenador INT NOT NULL,
  pregunta VARCHAR(255) NOT NULL,
  respuesta VARCHAR(255) NULL,
  fecha DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id_consulta),
  CONSTRAINT fk_consulta_practicante
    FOREIGN KEY (id_practicante) REFERENCES PRACTICANTE (id_practicante),
  CONSTRAINT fk_consulta_entrenador
    FOREIGN KEY (id_entrenador) REFERENCES ENTRENADOR (id_entrenador)
);

-- Conversación entre dos usuarios. No importa el rol.
-- Es el único canal de mensajes. La tabla CONSULTA del DER queda; las filas pasan al chat.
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

-- Hasta qué mensaje abrió cada persona en cada conversación (queda al cerrar sesión).
CREATE TABLE CONVERSACION_VISTA (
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

-- El horario fijo sigue en SOLICITUD.
-- Esta fila anota un día: ese horario no se usa y se recupera otro más tarde, el mismo día.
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

-- Lo que el practicante entrenó. Se anota al terminar la hora.
-- La rutina asignada sale de su pantalla.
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

-- Valor de la cuota del gimnasio. Hay una sola fila.
CREATE TABLE CUOTA (
  id_cuota INT NOT NULL,
  valor DECIMAL(10, 2) NOT NULL,
  PRIMARY KEY (id_cuota)
);

-- Cobro o pago. Lo registra un usuario administrador.
-- Cobro y pago exigen método de pago. El cobro exige practicante. El pago queda sin practicante y el detalle va en el concepto.
CREATE TABLE MOVIMIENTO (
  id_movimiento INT NOT NULL AUTO_INCREMENT,
  id_usuario INT NOT NULL,
  id_practicante INT NULL,
  fecha DATE NOT NULL,
  concepto VARCHAR(160) NOT NULL,
  monto DECIMAL(10, 2) NOT NULL,
  metodo_pago ENUM('efectivo', 'transferencia', 'debito', 'credito', 'mercado pago', 'billetera virtual') NULL,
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

-- Lista común de ejercicios. Sin entrenador: cualquiera puede sumarla a su rutina.
INSERT INTO EJERCICIO (id_entrenador, nombre, detalle) VALUES
(NULL, 'Sentadilla trasera', 'Barra sobre la espalda, bajada hasta que el muslo quede paralelo al piso.'),
(NULL, 'Sentadilla frontal', 'Barra al frente, sobre los hombros, con el torso erguido.'),
(NULL, 'Sentadilla goblet', 'Una mancuerna o pesa rusa sostenida contra el pecho.'),
(NULL, 'Peso muerto convencional', 'Barra desde el piso, agarre al ancho de los hombros.'),
(NULL, 'Peso muerto sumo', 'Pies abiertos y agarre por dentro de las piernas.'),
(NULL, 'Peso muerto rumano', 'Barra baja con las piernas casi extendidas, hasta sentir el femoral.'),
(NULL, 'Press de banca', 'Barra en banco plano, desde el pecho hasta los brazos extendidos.'),
(NULL, 'Press de banca con agarre cerrado', 'Igual que la banca, con las manos más juntas.'),
(NULL, 'Press militar', 'Barra desde los hombros hasta arriba, de pie.'),
(NULL, 'Arranque', 'La barra va del piso a los brazos extendidos sobre la cabeza en un solo movimiento.'),
(NULL, 'Cargada', 'La barra va del piso a los hombros en un solo movimiento.'),
(NULL, 'Envión', 'Desde los hombros, la barra sube a los brazos extendidos con un segundo impulso de piernas.'),
(NULL, 'Tirón de arranque', 'Primera parte del arranque: del piso hasta la cadera, sin recibir la barra.'),
(NULL, 'Tirón de cargada', 'Primera parte de la cargada: del piso hasta la cadera, sin recibir la barra.'),
(NULL, 'Press inclinado con barra', 'Banca inclinada, barra desde el pecho alto.'),
(NULL, 'Press declinado con barra', 'Banca declinada, énfasis en la parte baja del pecho.'),
(NULL, 'Press plano con mancuernas', 'Igual que la banca, una mancuerna en cada mano.'),
(NULL, 'Press inclinado con mancuernas', 'Banco inclinado, mancuernas desde los hombros.'),
(NULL, 'Aperturas con mancuernas', 'Brazos abiertos en banco plano, codos levemente flexionados.'),
(NULL, 'Fondos en paralelas', 'El cuerpo baja entre dos barras, con el torso un poco inclinado.'),
(NULL, 'Remo con barra', 'Torso inclinado, la barra sube hacia el abdomen.'),
(NULL, 'Remo Pendlay', 'La barra sale del piso en cada repetición, con la espalda paralela al suelo.'),
(NULL, 'Remo con mancuerna', 'Una mano apoyada en el banco, la mancuerna sube hacia la cadera.'),
(NULL, 'Remo al mentón', 'Barra sube por delante del cuerpo hasta la altura del mentón.'),
(NULL, 'Dominadas', 'Colgado de una barra fija, el mentón pasa la barra.'),
(NULL, 'Dominadas supinas', 'Igual que las dominadas, con las palmas hacia el cuerpo.'),
(NULL, 'Peso muerto desde soportes', 'La barra sale de los soportes, por encima de la rodilla.'),
(NULL, 'Encogimientos con barra', 'Barra en las manos, los hombros suben hacia las orejas.'),
(NULL, 'Press militar sentado', 'Barra desde los hombros, sentado en banco con respaldo.'),
(NULL, 'Press con mancuernas sentado', 'Una mancuerna en cada mano, desde los hombros hacia arriba.'),
(NULL, 'Press Arnold', 'Mancuernas que giran mientras suben, de palmas al cuerpo a palmas al frente.'),
(NULL, 'Elevaciones laterales', 'Mancuernas que suben hasta la altura de los hombros, brazos a los costados.'),
(NULL, 'Elevaciones frontales', 'Mancuernas o disco que suben al frente hasta la altura de los hombros.'),
(NULL, 'Pájaros', 'Torso inclinado, mancuernas que abren hacia atrás para la parte posterior del hombro.'),
(NULL, 'Sentadilla búlgara', 'Un pie atrás, apoyado en un banco, y la otra pierna baja en sentadilla.'),
(NULL, 'Zancadas con mancuernas', 'Paso largo al frente, la rodilla de atrás baja hacia el piso.'),
(NULL, 'Zancadas caminando', 'Zancadas seguidas, avanzando con cada paso.'),
(NULL, 'Paso al cajón', 'Un pie sube a un cajón y el cuerpo se incorpora arriba.'),
(NULL, 'Hip thrust', 'Espalda apoyada en un banco, la barra sobre la cadera sube hasta extenderla.'),
(NULL, 'Puente de glúteo', 'Acostado, la cadera sube del piso sin barra o con un disco.'),
(NULL, 'Buenos días', 'Barra en la espalda, el torso baja al frente con las piernas casi extendidas.'),
(NULL, 'Sentadilla con salto', 'Sentadilla sin carga y un salto al extender las piernas.'),
(NULL, 'Gemelos de pie', 'Barra en la espalda, las pantorrillas suben sobre un escalón.'),
(NULL, 'Gemelos sentado', 'Sentado, una mancuerna sobre cada rodilla, los talones suben.'),
(NULL, 'Curl con barra', 'Barra recta, los codos fijos, la barra sube hacia los hombros.'),
(NULL, 'Curl con barra Z', 'Igual que el curl, con barra zigzagueante.'),
(NULL, 'Curl con mancuernas', 'Una mancuerna por brazo, alternando o juntas.'),
(NULL, 'Curl martillo', 'Mancuernas con las palmas enfrentadas.'),
(NULL, 'Curl concentrado', 'Sentado, el codo apoyado en el muslo, una mancuerna.'),
(NULL, 'Press francés', 'Acostado, la barra baja hacia la frente con los codos fijos.'),
(NULL, 'Extensión de tríceps sobre la cabeza', 'Una mancuerna baja por detrás de la cabeza.'),
(NULL, 'Patada de tríceps', 'Torso inclinado, el antebrazo se extiende hacia atrás.'),
(NULL, 'Fondos en banco', 'Manos en un banco detrás del cuerpo, los codos bajan y suben.'),
(NULL, 'Plancha', 'Apoyo en antebrazos y puntas de pie, el cuerpo queda recto.'),
(NULL, 'Plancha lateral', 'Apoyo en un antebrazo, el cuerpo de costado.'),
(NULL, 'Abdominal corto', 'Acostado, los hombros se despegan del piso.'),
(NULL, 'Elevación de piernas', 'Acostado o colgado, las piernas suben juntas.'),
(NULL, 'Giro ruso', 'Sentado, un disco pasa de un lado al otro del torso.'),
(NULL, 'Insecto muerto', 'Acostado, un brazo y la pierna contraria se extienden sin arquear la espalda.'),
(NULL, 'Escaladores', 'En posición de plancha alta, las rodillas van al pecho de a una.'),
(NULL, 'Paseo del granjero', 'Una mancuerna pesada en cada mano, caminando erguido.'),
(NULL, 'Acarreo de valija', 'Una sola mancuerna a un costado, caminando sin inclinarse.');
