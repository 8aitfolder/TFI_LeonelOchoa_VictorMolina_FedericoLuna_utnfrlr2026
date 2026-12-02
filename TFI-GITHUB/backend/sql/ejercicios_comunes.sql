-- Lista común de ejercicios. No tiene entrenador: cualquiera puede sumarla a su rutina.
-- El ejercicio que crea un entrenador sigue con su id_entrenador y no entra en esta lista.

ALTER TABLE EJERCICIO MODIFY id_entrenador INT NULL;

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Sentadilla trasera', 'Barra sobre la espalda, bajada hasta que el muslo quede paralelo al piso.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Sentadilla trasera');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Sentadilla frontal', 'Barra al frente, sobre los hombros, con el torso erguido.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Sentadilla frontal');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Sentadilla goblet', 'Una mancuerna o pesa rusa sostenida contra el pecho.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Sentadilla goblet');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Peso muerto convencional', 'Barra desde el piso, agarre al ancho de los hombros.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Peso muerto convencional');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Peso muerto sumo', 'Pies abiertos y agarre por dentro de las piernas.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Peso muerto sumo');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Peso muerto rumano', 'Barra baja con las piernas casi extendidas, hasta sentir el femoral.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Peso muerto rumano');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Press de banca', 'Barra en banco plano, desde el pecho hasta los brazos extendidos.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Press de banca');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Press de banca con agarre cerrado', 'Igual que la banca, con las manos más juntas.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Press de banca con agarre cerrado');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Press militar', 'Barra desde los hombros hasta arriba, de pie.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Press militar');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Arranque', 'La barra va del piso a los brazos extendidos sobre la cabeza en un solo movimiento.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Arranque');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Cargada', 'La barra va del piso a los hombros en un solo movimiento.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Cargada');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Envión', 'Desde los hombros, la barra sube a los brazos extendidos con un segundo impulso de piernas.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Envión');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Tirón de arranque', 'Primera parte del arranque: del piso hasta la cadera, sin recibir la barra.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Tirón de arranque');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Tirón de cargada', 'Primera parte de la cargada: del piso hasta la cadera, sin recibir la barra.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Tirón de cargada');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Press inclinado con barra', 'Banca inclinada, barra desde el pecho alto.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Press inclinado con barra');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Press declinado con barra', 'Banca declinada, énfasis en la parte baja del pecho.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Press declinado con barra');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Press plano con mancuernas', 'Igual que la banca, una mancuerna en cada mano.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Press plano con mancuernas');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Press inclinado con mancuernas', 'Banco inclinado, mancuernas desde los hombros.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Press inclinado con mancuernas');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Aperturas con mancuernas', 'Brazos abiertos en banco plano, codos levemente flexionados.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Aperturas con mancuernas');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Fondos en paralelas', 'El cuerpo baja entre dos barras, con el torso un poco inclinado.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Fondos en paralelas');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Remo con barra', 'Torso inclinado, la barra sube hacia el abdomen.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Remo con barra');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Remo Pendlay', 'La barra sale del piso en cada repetición, con la espalda paralela al suelo.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Remo Pendlay');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Remo con mancuerna', 'Una mano apoyada en el banco, la mancuerna sube hacia la cadera.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Remo con mancuerna');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Remo al mentón', 'Barra sube por delante del cuerpo hasta la altura del mentón.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Remo al mentón');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Dominadas', 'Colgado de una barra fija, el mentón pasa la barra.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Dominadas');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Dominadas supinas', 'Igual que las dominadas, con las palmas hacia el cuerpo.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Dominadas supinas');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Peso muerto desde soportes', 'La barra sale de los soportes, por encima de la rodilla.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Peso muerto desde soportes');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Encogimientos con barra', 'Barra en las manos, los hombros suben hacia las orejas.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Encogimientos con barra');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Press militar sentado', 'Barra desde los hombros, sentado en banco con respaldo.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Press militar sentado');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Press con mancuernas sentado', 'Una mancuerna en cada mano, desde los hombros hacia arriba.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Press con mancuernas sentado');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Press Arnold', 'Mancuernas que giran mientras suben, de palmas al cuerpo a palmas al frente.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Press Arnold');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Elevaciones laterales', 'Mancuernas que suben hasta la altura de los hombros, brazos a los costados.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Elevaciones laterales');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Elevaciones frontales', 'Mancuernas o disco que suben al frente hasta la altura de los hombros.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Elevaciones frontales');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Pájaros', 'Torso inclinado, mancuernas que abren hacia atrás para la parte posterior del hombro.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Pájaros');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Sentadilla búlgara', 'Un pie atrás, apoyado en un banco, y la otra pierna baja en sentadilla.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Sentadilla búlgara');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Zancadas con mancuernas', 'Paso largo al frente, la rodilla de atrás baja hacia el piso.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Zancadas con mancuernas');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Zancadas caminando', 'Zancadas seguidas, avanzando con cada paso.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Zancadas caminando');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Paso al cajón', 'Un pie sube a un cajón y el cuerpo se incorpora arriba.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Paso al cajón');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Hip thrust', 'Espalda apoyada en un banco, la barra sobre la cadera sube hasta extenderla.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Hip thrust');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Puente de glúteo', 'Acostado, la cadera sube del piso sin barra o con un disco.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Puente de glúteo');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Buenos días', 'Barra en la espalda, el torso baja al frente con las piernas casi extendidas.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Buenos días');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Sentadilla con salto', 'Sentadilla sin carga y un salto al extender las piernas.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Sentadilla con salto');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Gemelos de pie', 'Barra en la espalda, las pantorrillas suben sobre un escalón.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Gemelos de pie');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Gemelos sentado', 'Sentado, una mancuerna sobre cada rodilla, los talones suben.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Gemelos sentado');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Curl con barra', 'Barra recta, los codos fijos, la barra sube hacia los hombros.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Curl con barra');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Curl con barra Z', 'Igual que el curl, con barra zigzagueante.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Curl con barra Z');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Curl con mancuernas', 'Una mancuerna por brazo, alternando o juntas.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Curl con mancuernas');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Curl martillo', 'Mancuernas con las palmas enfrentadas.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Curl martillo');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Curl concentrado', 'Sentado, el codo apoyado en el muslo, una mancuerna.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Curl concentrado');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Press francés', 'Acostado, la barra baja hacia la frente con los codos fijos.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Press francés');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Extensión de tríceps sobre la cabeza', 'Una mancuerna baja por detrás de la cabeza.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Extensión de tríceps sobre la cabeza');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Patada de tríceps', 'Torso inclinado, el antebrazo se extiende hacia atrás.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Patada de tríceps');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Fondos en banco', 'Manos en un banco detrás del cuerpo, los codos bajan y suben.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Fondos en banco');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Plancha', 'Apoyo en antebrazos y puntas de pie, el cuerpo queda recto.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Plancha');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Plancha lateral', 'Apoyo en un antebrazo, el cuerpo de costado.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Plancha lateral');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Abdominal corto', 'Acostado, los hombros se despegan del piso.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Abdominal corto');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Elevación de piernas', 'Acostado o colgado, las piernas suben juntas.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Elevación de piernas');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Giro ruso', 'Sentado, un disco pasa de un lado al otro del torso.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Giro ruso');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Insecto muerto', 'Acostado, un brazo y la pierna contraria se extienden sin arquear la espalda.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Insecto muerto');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Escaladores', 'En posición de plancha alta, las rodillas van al pecho de a una.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Escaladores');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Paseo del granjero', 'Una mancuerna pesada en cada mano, caminando erguido.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Paseo del granjero');

INSERT INTO EJERCICIO (id_entrenador, nombre, detalle)
SELECT NULL, 'Acarreo de valija', 'Una sola mancuerna a un costado, caminando sin inclinarse.'
WHERE NOT EXISTS (SELECT 1 FROM EJERCICIO WHERE id_entrenador IS NULL AND nombre = 'Acarreo de valija');
