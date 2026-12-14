# Atlas

Sistema web de gestión para un gimnasio de levantamiento libre.

Atlas centraliza el ingreso de personas, la caja, las fichas, la agenda, las rutinas y la conversación entre administrador, entrenador y practicante. Es una sola aplicación web: el servidor publica las pantallas y habla con MySQL.

| | |
| --- | --- |
| Producto | Aplicación web |
| Código | Carpeta `TFI-GITHUB/` |
| Puerto por defecto | `http://localhost:3000` |

---

## Qué hace el sistema

Cada persona entra con nombre o correo y contraseña. La sesión abre solo el menú de su rol.

### Administrador

- Alta de administradores, entrenadores y practicantes. El practicante se crea sin entrenador. Al guardar, un aviso dice que el usuario quedó creado; se cierra con Cerrar o a los 5 segundos
- Caja: valor de la cuota, cobros (cuota) y pagos (egresos), con método efectivo, débito, crédito o billetera virtual; resultado del mes y lo que falta recaudar
- Fichas de practicantes, entrenadores y administradores; agenda de un entrenador. La baja deja la cuenta inactiva y se puede volver a activar
- Tablero de inicio, con deudores sobre el total de practicantes, y conversación con el resto del personal y los practicantes

### Entrenador

- Ejercicios propios y rutinas (alimentación y descanso incluidos)
- Asignación de una rutina a varios practicantes a cargo
- Agenda (día, hora, cupo, libre o con entrenador) y bajas de la clase. El pedido con lugar queda aceptado al pedirlo
- Inicio del día y conversación

### Practicante

- Pedido de turnos, baja y recuperación de hora el mismo día (con ficha activa y cuota del mes). Si hay lugar, el turno queda aceptado. Si todavía no tiene entrenador, queda el del horario elegido
- Consulta de rutina asignada, marcas de series y repeticiones del día, y registro semanal
- Inicio y conversación con su entorno. Si falta la cuota del mes, el inicio muestra un aviso para pagarla y poder solicitar prácticas; se cierra con Cerrar o a los 10 segundos

### Reglas automáticas (una vez por día de calendario, al abrir una pantalla con sesión)

1. Las consultas antiguas pasan al canal de mensajes; se borran mensajes con más de siete días.
2. Tras la última hora del día se anotan ejercicios en el registro y se retiran asignaciones vencidas.
3. Se sueltan horarios fijos si la ficha está inactiva o falta un cobro positivo del mes.

---

## Requisitos

| Componente | Notas |
| --- | --- |
| Node.js | Compatible con el `package.json` del backend |
| MySQL 8 | Permiso para crear bases y tablas |
| Cliente SQL (opcional) | Para ejecutar el script de instalación |

Dependencias del servidor (`TFI-GITHUB/backend/package.json`): `express`, `express-session`, `mysql2`.

---

## Instalación

### 1. Base de datos

En un cliente MySQL, ejecutar una sola vez (instalación nueva):

`TFI-GITHUB/backend/sql/crear_tablas.sql`

Crea la base `atlas`, las tablas y el primer administrador. El correo y la contraseña iniciales están solo en ese script.

En una base ya cargada no se vuelve a ejecutar ese archivo. Migraciones puntuales: `TFI-GITHUB/backend/sql/LEEME.txt`.

### 2. Servidor

```bash
cd TFI-GITHUB/backend
npm install
npm start
```

Abrir `http://localhost:3000` (la raíz muestra el ingreso).

### 3. Variables de entorno

| Variable | Significado | Valor si no se define |
| --- | --- | --- |
| `MYSQL_HOST` | Equipo de MySQL | `localhost` |
| `MYSQL_USER` | Usuario de MySQL | `root` |
| `MYSQL_PASSWORD` | Contraseña | vacía |
| `ATLAS_DB_NAME` | Nombre de la base | `atlas` |
| `ATLAS_SESSION_SECRET` | Secreto de sesión | valor local de desarrollo |
| `ATLAS_ADMIN_CORREO` y `ATLAS_ADMIN_CLAVE` | Correo y clave del administrador | sin cambio si faltan |
| `ATLAS_ADMIN2_CORREO` y `ATLAS_ADMIN2_CLAVE` | Segundo administrador | sin cambio si faltan |
| `ATLAS_ENTRENADOR_CORREO` y `ATLAS_ENTRENADOR_CLAVE` | Primer entrenador | sin cambio si faltan |
| `ATLAS_ENTRENADOR2_CORREO` y `ATLAS_ENTRENADOR2_CLAVE` | Segundo entrenador | sin cambio si faltan |
| `ATLAS_PRACTICANTE_CORREO` y `ATLAS_PRACTICANTE_CLAVE` | Primer practicante | sin cambio si faltan |
| `ATLAS_PRACTICANTE2_CORREO` y `ATLAS_PRACTICANTE2_CLAVE` | Segundo practicante | sin cambio si faltan |
| `ATLAS_LIBRE_CORREO` y `ATLAS_LIBRE_CLAVE` | Practicante de entrenamiento libre | sin cambio si faltan |
| `ATLAS_DEMO_PASSWORD` | Clave de las cuentas de prueba si una clave propia está vacía | la del administrador inicial |
| `ATLAS_LEONEL_CLAVE` | Clave de leonel_admin, leonel_entrenador y leonel_practicante | no se crean si falta |

Plantilla: `TFI-GITHUB/backend/.env.example`. El archivo `.env` real no se publica. Al arrancar, `server.js` lee ese archivo, aplica las claves de esas cuentas y deja creados leonel_admin, leonel_entrenador y leonel_practicante.

Ejemplo en Windows PowerShell:

```powershell
cd TFI-GITHUB\backend
$env:MYSQL_PASSWORD = "tu_contraseña"
npm start
```

### 4. Datos de demostración (opcional)

```bash
node cargar-datos-demo.js
```

Deja dos administradores, dos entrenadores, dos practicantes con entrenador y un practicante de entrenamiento libre, con turnos de la semana, rutinas, pagos y conversaciones de prueba. Las claves quedan en las variables de entorno.

### 5. Pruebas (opcional)

```bash
npm test
```

Usa un esquema MySQL temporal; no toca la base de trabajo.

---

## Arquitectura

```
Navegador  →  Express (server.js → app.js)  →  MySQL (base atlas)
                 │
                 ├─ middleware (rol, reglas del día, encabezado)
                 ├─ módulos por función (sesion, inicios, altas, ejercicios, caja,
                 │  asignaciones, agenda, fichas, rutinas, horarios, solicitudes, chat):
                 │  rutas → servicio → consultas → vista
                 ├─ comun/, config/, servicios/mantenimiento.js, sql/
                 └─ frontend/ (HTML, CSS, JS por compartido / rol)
```

- Puerto **3000**
- Las rutas dinámicas de rol se registran antes de los archivos estáticos
- Detalle de capas: `TFI-GITHUB/backend/ARQUITECTURA.txt`

**Stack:** Node.js, Express 5, express-session, MySQL 8, mysql2, HTML/CSS/JavaScript en el navegador.

---

## Diagrama entidad–relación

Esquema vigente del instalador `crear_tablas.sql`.

```mermaid
erDiagram
  USUARIO ||--o| ENTRENADOR : es
  USUARIO ||--o| PRACTICANTE : es
  ENTRENADOR ||--o{ PRACTICANTE : a_cargo
  ENTRENADOR ||--o{ TURNO : agenda
  ENTRENADOR ||--o{ EJERCICIO : define
  ENTRENADOR ||--o{ RUTINA : arma
  PRACTICANTE ||--o{ SOLICITUD : pide
  TURNO ||--o{ SOLICITUD : recibe
  RUTINA ||--o{ RUTINA_EJERCICIO : incluye
  EJERCICIO ||--o{ RUTINA_EJERCICIO : figura_en
  RUTINA ||--o{ ASIGNACION : se_asigna
  PRACTICANTE ||--o{ ASIGNACION : recibe
  PRACTICANTE ||--o{ CONSULTA : plantea
  ENTRENADOR ||--o{ CONSULTA : responde
  USUARIO ||--o{ MENSAJE : participa
  USUARIO ||--o{ CONVERSACION_VISTA : lee
  PRACTICANTE ||--o{ RECUPERACION : recupera
  TURNO ||--o{ RECUPERACION : origen_destino
  PRACTICANTE ||--o{ REGISTRO : entrena
  USUARIO ||--o{ MOVIMIENTO : registra
  PRACTICANTE ||--o{ MOVIMIENTO : cuota
  CUOTA {
    int id_cuota PK
    decimal valor
  }

  USUARIO {
    int id_usuario PK
    string nombre
    string correo
    string contrasena
    enum rol
    enum estado
  }
  ENTRENADOR {
    int id_entrenador PK
    int id_usuario FK
  }
  PRACTICANTE {
    int id_practicante PK
    int id_usuario FK
    int id_entrenador FK
    enum estado
    bool cuota_al_dia
  }
  TURNO {
    int id_turno PK
    int id_entrenador FK
    string dia
    time hora
    int cupo
    enum tipo
  }
  SOLICITUD {
    int id_solicitud PK
    int id_practicante FK
    int id_turno FK
    enum estado
  }
  EJERCICIO {
    int id_ejercicio PK
    int id_entrenador FK
    string nombre
    string detalle
  }
  RUTINA {
    int id_rutina PK
    int id_entrenador FK
    string nombre
    string alimentacion
    string descanso_cuidado
  }
  RUTINA_EJERCICIO {
    int id_rutina PK_FK
    int id_ejercicio PK_FK
    int orden
    int series
    int repeticiones
  }
  ASIGNACION {
    int id_asignacion PK
    int id_rutina FK
    int id_practicante FK
  }
  CONSULTA {
    int id_consulta PK
    int id_practicante FK
    int id_entrenador FK
    string pregunta
    string respuesta
    datetime fecha
  }
  MENSAJE {
    int id_mensaje PK
    int id_usuario_a FK
    int id_usuario_b FK
    int id_autor FK
    string texto
    datetime fecha
  }
  CONVERSACION_VISTA {
    int id_usuario PK_FK
    int id_otro PK_FK
    int id_mensaje_visto
  }
  RECUPERACION {
    int id_recuperacion PK
    int id_practicante FK
    int id_turno FK
    int id_turno_recuperacion FK
    date fecha
    string motivo
  }
  REGISTRO {
    int id_registro PK
    int id_practicante FK
    date fecha
    string rutina
    string ejercicio
    int orden
    int series
    int repeticiones
  }
  MOVIMIENTO {
    int id_movimiento PK
    int id_usuario FK
    int id_practicante FK
    date fecha
    string concepto
    decimal monto
    enum metodo_pago
    enum tipo
  }
```

### Tablas en breve

| Tabla | Función |
| --- | --- |
| `USUARIO` | Persona que ingresa (rol administrador, entrenador o practicante; estado activo o inactivo) |
| `ENTRENADOR` / `PRACTICANTE` | Extensión del usuario; el practicante puede tener entrenador a cargo, estado de ficha y cuota |
| `TURNO` / `SOLICITUD` | Agenda y pedidos (`pendiente`, `aceptada`, `rechazada`, `baja_pedida`) |
| `EJERCICIO` / `RUTINA` / `RUTINA_EJERCICIO` / `ASIGNACION` | Catálogo, rutina con alimentación y descanso, ejercicios ordenados, misma rutina a varios practicantes |
| `CONSULTA` | Filas históricas; el canal activo es `MENSAJE` |
| `MENSAJE` / `CONVERSACION_VISTA` | Conversación entre dos usuarios; hasta qué mensaje abrió cada uno |
| `RECUPERACION` | Cambio de hora el mismo día |
| `REGISTRO` | Ejercicios anotados al cerrar el día |
| `MOVIMIENTO` | Cobro (con practicante) o pago (sin practicante); ambos con método (efectivo, débito, crédito o billetera virtual) |
| `CUOTA` | Valor actual de la cuota del gimnasio |

---

## Estructura del repositorio

```
.
├── README.md
├── LEEME.txt
├── .gitignore
└── TFI-GITHUB/
    ├── frontend/          pantallas, estilos y scripts del navegador
    └── backend/           servidor, SQL, módulos y pruebas
        ├── server.js
        ├── app.js
        ├── sql/crear_tablas.sql
        ├── .env.example
        └── ARQUITECTURA.txt
```

Guías operativas por carpeta: `LEEME.txt` en raíz, `TFI-GITHUB/`, `backend/`, `frontend/` y `sql/`.

---

## Notas de operación

- Despliegue previsto como aplicación local en el puerto 3000; este documento no describe un hosting en la nube.
- Las contraseñas se almacenan según el diseño del script de instalación; no se publican aquí.
- Si el primer acceso del día ocurre antes del cierre de la última clase, el comportamiento de las reglas diarias está detallado en `TFI-GITHUB/backend/pruebas/COBERTURA.txt`.
