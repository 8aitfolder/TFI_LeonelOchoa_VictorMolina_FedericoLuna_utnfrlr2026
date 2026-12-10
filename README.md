# Atlas

**Sistema web de gestión para un gimnasio de levantamiento libre**  
Trabajo Final Integrador — Universidad Tecnológica Nacional, Facultad Regional La Rioja  
Grupo 5 · Cierre previsto: 18 de diciembre de 2026

| Campo | Dato |
| --- | --- |
| Equipo | Leonel Máximo Ochoa, Victor Benjamin Molina, Federico Gabriel Luna |
| Cliente | Gimnasio de levantamiento libre |
| Tipo de producto | Aplicación web de una sola pieza |
| Código en este repositorio | Carpeta `TFI-GITHUB/` |
| Documentación de cátedra | Carpeta `documentos/` (no versionada en el remoto del equipo) |

---

## 1. Presentación

Atlas es una aplicación web que organiza el trabajo diario de un gimnasio de levantamiento libre según tres roles: **administrador**, **entrenador** y **practicante**. Cada persona ingresa con nombre o correo y contraseña; la sesión determina el menú y las pantallas disponibles. Un rol no abre las pantallas de otro.

La situación, el problema, los objetivos, las tecnologías de referencia, el diagrama de Gantt y el DER de partida constan en la primera entrega técnica del grupo. Este repositorio concentra el **código ejecutable** y la documentación operativa necesaria para instalar, comprender y evaluar el programa.

La redacción de este documento sigue los criterios de precisión, claridad, concisión y objetividad de las guías de informe técnico de la cátedra.

---

## 2. Objetivos del sistema

A partir de la primera entrega y de las decisiones de diseño posteriores, el sistema apunta a:

1. Permitir el ingreso diferenciado por rol y el control de sesión.
2. Registrar administradores, entrenadores y practicantes, con asignación de entrenador a cargo y estado de ficha.
3. Registrar cobros (cuota) y pagos (egresos), y mostrar el resultado del mes calendario.
4. Administrar fichas de practicantes y la agenda visible de entrenadores.
5. Permitir al entrenador definir ejercicios, armar rutinas, asignarlas y gestionar turnos y solicitudes.
6. Permitir al practicante pedir horarios, consultar su rutina y comunicarse con su entorno.
7. Mantener un canal de mensajes entre usuarios, con vigencia acotada.
8. Dejar el programa instalable, documentado y verificable mediante pruebas repetibles.

---

## 3. Alcance funcional por rol

### 3.1. Ingreso (común)

- Campos: usuario (nombre o correo) y contraseña.
- Si hay una sola coincidencia en `USUARIO`, se guarda en sesión `id_usuario`, `rol` y `nombre`, y se abre el menú del rol.
- Si el nombre corresponde a más de una persona, se exige el correo.
- Sin sesión, toda pantalla de rol vuelve al ingreso.
- Salir destruye la sesión.

### 3.2. Administrador

| Función | Qué hace | Efecto principal |
| --- | --- | --- |
| Alta unificada | Crea administrador, entrenador o practicante | Filas en `USUARIO` y, según el caso, `ENTRENADOR` o `PRACTICANTE` |
| Caja — cobro | Fecha, concepto, monto, practicante y método de pago | `MOVIMIENTO` tipo cobro; actualiza `cuota_al_dia` si el cobro es positivo en el mes actual |
| Caja — pago | Fecha, concepto, monto y método | `MOVIMIENTO` tipo pago, con método y sin practicante; no altera cuotas |
| Resultado del mes | Selección de mes | Cobros, pagos, resultado y lo que falta recaudar (cuotas de quienes aún no pagaron); montos con `$` y colores |
| Fichas | Estado de practicantes; agenda de un entrenador | Alta/baja de ficha; puede soltar horarios fijos; permite quitar horas de agenda |
| Inicio | Tablero | Deudores, cifras del mes, clases de hoy y conversación |
| Conversación | Canal único de mensajes (consulta y chat fusionados); pendientes con ícono de carta, listado de a cinco; al abrir se marca leído en la base | `MENSAJE` y `CONVERSACION_VISTA` (las filas viejas de `CONSULTA` pasan a este canal) |

### 3.3. Entrenador

| Función | Qué hace | Efecto principal |
| --- | --- | --- |
| Ejercicios | Alta de ejercicios propios | `EJERCICIO` con `id_entrenador` de la sesión |
| Rutina | Nombre, alimentación, descanso; alta de ejercicios con orden, series y repeticiones | `RUTINA`, `RUTINA_EJERCICIO` (también ejercicios comunes sin entrenador) |
| Asignación | Une una rutina con practicantes a cargo | `ASIGNACION` sin copiar la rutina |
| Agenda | Día, horas, cupo, tipo libre o con entrenador | `TURNO`; permite sacar horas con confirmación |
| Solicitudes | Aceptar, rechazar, gestionar bajas | `SOLICITUD` (`pendiente`, `aceptada`, `rechazada`, `baja_pedida`); el cupo cuenta aceptadas y bajas pedidas |
| Inicio y conversación | Clases de hoy, pedidos, conversación | Solo opera sobre turnos, rutinas y practicantes a su cargo |

### 3.4. Practicante

| Función | Qué hace | Efecto principal |
| --- | --- | --- |
| Horarios | Ver grilla, pedir turno, pedir baja, recuperar hora el mismo día | `SOLICITUD`, `RECUPERACION`; exige ficha activa y cobro positivo del mes |
| Rutina | Ver asignación y registro semanal | `ASIGNACION`, `RUTINA`, `REGISTRO` |
| Inicio y conversación | Cuota, horas, semana, rutina, mensajes | Comunicación con el entrenador u otras personas en el canal único de conversación |

### 3.5. Reglas diarias (sin pantalla propia)

Con sesión, al abrir una pantalla de rol, una vez por día de calendario:

1. Las filas de `CONSULTA` pasan a `MENSAJE` (conversación unificada) y se borran mensajes/consultas con más de siete días.
2. Tras la última hora del día, se anotan ejercicios en `REGISTRO` y se retiran asignaciones vencidas.
3. Los horarios fijos se sueltan (pasan a `rechazada`) si la ficha está inactiva o falta un cobro positivo del mes.

Si ese día nadie entra, esas reglas no se ejecutan. El cambio de estado en fichas puede disparar el soltado de horarios al guardar.

---

## 4. Stack tecnológico

| Capa | Tecnología | Uso en Atlas |
| --- | --- | --- |
| Lenguaje del servidor | JavaScript (Node.js) | Publicación de páginas, formularios y consultas |
| Marco HTTP | Express 5 | Rutas, sesión y archivos estáticos |
| Sesión | express-session | Identidad y rol tras el ingreso |
| Base de datos | MySQL 8 | Persistencia del DER ampliado |
| Cliente SQL | mysql2 | Pool de conexiones |
| Presentación | HTML, CSS, JavaScript en el navegador | Pantallas por rol, temas de color, tablas |
| Herramientas de construcción (no forman el producto) | Cursor, Visual Studio, DBeaver | Desarrollo y administración de la base |

No se incorpora React ni una aplicación nativa para celular: el alcance es una sola aplicación web, con presentación adaptable a pantallas chicas.

Dependencias declaradas en `TFI-GITHUB/backend/package.json`: `express`, `express-session`, `mysql2`.

---

## 5. Arquitectura del software

```
Navegador  →  Express (server.js → app.js)  →  MySQL (base atlas)
                 │
                 ├─ middleware: rol, reglas del día, encabezado
                 ├─ módulos (ejercicios/, caja/): rutas → servicio → consultas → vista
                 ├─ rutas/ y vistas/: resto de funciones
                 └─ frontend/: HTML, CSS, JS, tipografías e imágenes
```

- `server.js` abre el puerto **3000**.
- `app.js` monta sesión, control de acceso, módulos y el frontend.
- Las rutas dinámicas de rol se registran **antes** de los archivos estáticos, para que el HTML generado no quede tapado por la plantilla en disco.
- `ejercicios/` y `caja/` siguen el mismo patrón de responsabilidades (HTTP, reglas, SQL, HTML).
- El detalle de capas está en `TFI-GITHUB/backend/ARQUITECTURA.txt`.

---

## 6. Modelo de datos (resumen)

Partida: DER de la primera entrega (`USUARIO`, `ENTRENADOR`, `PRACTICANTE`, `TURNO`, `SOLICITUD`, `RUTINA`, `CONSULTA`, `MOVIMIENTO`).

Ampliaciones vigentes en el script de instalación:

| Tabla / atributo | Rol en el sistema |
| --- | --- |
| `EJERCICIO` | Ejercicio propio o común (`id_entrenador` nulo) |
| `RUTINA` | Sin practicante; incluye alimentación y descanso |
| `RUTINA_EJERCICIO` | Orden, series y repeticiones |
| `ASIGNACION` | Misma rutina, varios practicantes |
| `SOLICITUD.estado` | Incluye `baja_pedida` |
| `MENSAJE` | Conversación entre dos usuarios (canal único; sustituye la consulta aparte) |
| `CONVERSACION_VISTA` | Hasta qué mensaje abrió cada persona (persiste al cerrar sesión) |
| `RECUPERACION` | Cambio de hora el mismo día |
| `REGISTRO` | Ejercicios anotados al cerrar el día |
| `MOVIMIENTO.metodo_pago` | Método del cobro y del pago |

El instalador único es `TFI-GITHUB/backend/sql/crear_tablas.sql`. Se ejecuta en una **base nueva**. En una base ya cargada no se vuelve a ejecutar; existen scripts sueltos solo para migraciones históricas (ver `TFI-GITHUB/backend/sql/LEEME.txt`).

---

## 7. Estructura del repositorio

```
.
├── README.md                 ← este documento (visión del proyecto en GitHub)
├── LEEME.txt                 ← arranque breve en la raíz
├── .gitignore
└── TFI-GITHUB/
    ├── LEEME.txt
    ├── frontend/             ← páginas, css, js, tipografías, imágenes
    │   ├── ingreso.html
    │   ├── administrador/
    │   ├── entrenador/
    │   ├── practicante/
    │   ├── css/  js/  fonts/  img/
    │   └── LEEME.txt (y LEEME por carpeta)
    └── backend/
        ├── server.js         ← arranque
        ├── app.js            ← composición
        ├── package.json
        ├── .env.example
        ├── ARQUITECTURA.txt
        ├── LEEME.txt
        ├── config/           ← MySQL y ruta al frontend
        ├── comun/            ← fechas, HTML, errores, horas, iconos
        ├── middleware/
        ├── ejercicios/       ← módulo
        ├── caja/             ← módulo
        ├── rutas/  vistas/   ← resto de pantallas
        ├── servicios/        ← mantenimiento diario, agenda
        ├── sql/              ← crear_tablas.sql y migraciones
        ├── pruebas/          ← contratos HTTP + MySQL
        └── cargar-datos-demo.js
```

En la máquina de trabajo del equipo existen además `documentos/`, `bitacora.txt` e `informe_de_cambios.txt`. Esos materiales de cátedra y de seguimiento **no se publican** en el remoto, de acuerdo con la política de qué se versiona.

---

## 8. Requisitos previos

1. **Node.js** (compatible con el `package.json` del backend; se verificó con Node.js 24 en el entorno de desarrollo del equipo).
2. **MySQL** 8 (o compatible), con permiso para crear bases y tablas.
3. Cliente SQL opcional (por ejemplo DBeaver) para ejecutar `crear_tablas.sql`.

---

## 9. Instalación y ejecución

### 9.1. Base de datos (una sola vez en instalación nueva)

1. Abrir un cliente MySQL.
2. Ejecutar el contenido de `TFI-GITHUB/backend/sql/crear_tablas.sql`.
3. Comprobar que exista la base `atlas` (o el nombre que se configure después) y el administrador inicial.

El correo y la contraseña del primer administrador constan **únicamente** en ese script (comentario junto al `INSERT`). No se reproducen en este README.

### 9.2. Dependencias y servidor

```bash
cd TFI-GITHUB/backend
npm install
npm start
```

La aplicación queda en `http://localhost:3000`. La raíz sirve el ingreso.

### 9.3. Variables de entorno

No es obligatorio editar el código. Se usan:

| Variable | Significado | Si no se define |
| --- | --- | --- |
| `MYSQL_HOST` | Equipo de MySQL | `localhost` |
| `MYSQL_USER` | Usuario de MySQL | `root` |
| `MYSQL_PASSWORD` | Contraseña del usuario | vacía |
| `ATLAS_DB_NAME` | Nombre de la base | `atlas` |
| `ATLAS_SESSION_SECRET` | Secreto de la sesión web | valor local de desarrollo |

Plantilla: `TFI-GITHUB/backend/.env.example`. Un archivo `.env` real **no** se sube al repositorio.

Ejemplo en Windows PowerShell:

```powershell
cd TFI-GITHUB\backend
$env:MYSQL_PASSWORD = "tu_contraseña"
npm start
```

### 9.4. Datos de demostración (opcional)

```bash
node cargar-datos-demo.js
```

Carga un volumen de prueba (entrenadores y practicantes). No reemplaza al administrador inicial. La clave de esas cuentas de prueba está indicada en el propio script, no en este README.

---

## 10. Pruebas

Desde `TFI-GITHUB/backend`:

```bash
npm test
```

Las pruebas:

- crean un esquema MySQL temporal;
- ejercen flujos HTTP (ingreso, altas, caja, ejercicios, rutinas, agenda, mantenimiento);
- contrastan pantallas y filas;
- eliminan el esquema al terminar.

No utilizan la base de trabajo. La variable `ATLAS_QA_ORIGINAL` solo se usa si se desea comparar a propósito con un `server.js` de referencia; en uso normal debe permanecer sin definir.

---

## 11. Criterios de diseño relevantes para la evaluación

1. **Separación por responsabilidades** en el servidor: arranque, sesión, módulos por función, consultas SQL y armado de HTML.
2. **Misma aplicación web** para escritorio y pantalla chica (CSS adaptable; sin app nativa).
3. **Integridad por rol**: el middleware bloquea carpetas ajenas; las escrituras comprueban pertenencia (turnos, rutinas, practicantes a cargo).
4. **Caja coherente con el DER ampliado**: cobro con método y practicante; pago con método y sin practicante; resultado = cobros − pagos; montos formateados y coloreados en el inicio y en la caja.
5. **Conversación unificada** con lectura persistente (`CONVERSACION_VISTA`).
6. **Instalación reproducible** con un script SQL final y variables de entorno, sin secretos en el texto público del repositorio.
7. **Documentación operativa** en `LEEME.txt` por carpeta y arquitectura en `ARQUITECTURA.txt`.

---

## 12. Mapa de documentación

| Documento | Ubicación | Contenido |
| --- | --- | --- |
| README del proyecto | `README.md` (raíz) | Visión, alcance, instalación y criterios de evaluación |
| Arranque breve | `LEEME.txt`, `TFI-GITHUB/LEEME.txt` | Pasos mínimos |
| Backend | `TFI-GITHUB/backend/LEEME.txt` | Carpetas y comportamiento |
| Arquitectura | `TFI-GITHUB/backend/ARQUITECTURA.txt` | Capas y módulos |
| SQL | `TFI-GITHUB/backend/sql/LEEME.txt` | Instalador y migraciones |
| Frontend | `TFI-GITHUB/frontend/**/LEEME.txt` | Pantallas por rol y recursos |
| Informe y normas de cátedra | `documentos/` (local) | Primera entrega, Gantt, guías APA e informe final |

---

## 13. Contribución dentro del equipo

El repositorio central es del equipo (Victor, Leonel y Federico). Antes de integrar o publicar:

1. `git fetch` y revisión de commits ajenos.
2. Lectura del diff del compañero.
3. Registro local en el informe de cambios / bitácora cuando corresponda.
4. Sin `push --force` sobre el trabajo no integrado.

El código se mantiene en español en comentarios y textos de pantalla orientados al usuario del gimnasio.

---

## 14. Estado y limitaciones conocidas

- El programa opera como aplicación web local (puerto 3000); no se describe aquí un despliegue en la nube.
- Las contraseñas de usuario se almacenan según el diseño actual del script de instalación (sin presentar el valor en este documento).
- La limitación de las reglas diarias si el primer acceso del día ocurre antes del cierre de la última clase está documentada en el inventario de pruebas (`TFI-GITHUB/backend/pruebas/COBERTURA.txt`).

---

## 15. Referencia académica

Universidad Tecnológica Nacional — Facultad Regional La Rioja.  
Trabajo Final Integrador.  
Profesor de la materia / profesor tutor: según carátula de la primera entrega del grupo.  

Primera entrega de referencia: *Atlas — entrega TFI grupo 5* (PDF en `documentos/`, no publicado en el remoto).

---

*Documento del repositorio de código. Se actualiza cuando cambian el alcance funcional publicado, la forma de instalación, la arquitectura del backend o las variables de entorno.*
