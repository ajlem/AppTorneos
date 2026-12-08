# Torneando

Aplicación multiplataforma para **crear y gestionar torneos deportivos de cualquier disciplina**, desde una liga de fútbol hasta una competición de atletismo con varios participantes por prueba.

Proyecto desarrollado para la asignatura **Laboratorio de Proyectos de Software** (4.º curso, 2025-26) del **Grado en Ingeniería Informática**.

> **Equipo:** Antonio Marí, Antoni Jaume, Juan Marí, Jiasheng Liu

La asignatura consistía en plantear y desarrollar un proyecto propio en equipo, cumpliendo una planificación y una carga de trabajo equivalentes a los créditos ECTS de la asignatura. En nuestro caso optamos por construir una aplicación completa **front + back** y aprovecharla para aprender tecnologías que no habíamos usado antes, principalmente **Flutter/Dart** para el cliente y **Node.js + PostgreSQL** para el servidor.

---

## Índice

- [Funcionalidades](#funcionalidades)
- [Tecnologías](#tecnologías)
- [Arquitectura](#arquitectura)
- [Estructura del repositorio](#estructura-del-repositorio)
- [Modelo de datos](#modelo-de-datos)
- [Formatos de torneo](#formatos-de-torneo)
- [Sistema ELO y predicciones](#sistema-elo-y-predicciones)
- [API REST](#api-rest)
- [Puesta en marcha](#puesta-en-marcha)
- [Pruebas](#pruebas)
- [Limitaciones y líneas de mejora](#limitaciones-y-líneas-de-mejora)

---

## Funcionalidades

### Usuarios y perfiles

- Registro e inicio de sesión con contraseña hasheada y **token JWT**.
- Perfil de usuario editable, con foto de perfil.
- Tema claro/oscuro persistente entre sesiones.
- Notificaciones e invitaciones (a equipos y a torneos como árbitro).

### Equipos y categorías

- Catálogo de **categorías** deportivas con icono, número de participantes por partido y norma de puntuación.
- Asociación entre categorías y tipos de torneo disponibles.
- Creación y gestión de equipos, con icono, plantilla de jugadores y entrenadores.
- Solicitudes de ingreso a un equipo, con aceptación o rechazo por parte del entrenador.

### Torneos

- Creación de torneos mediante un asistente, eligiendo categoría, tipo de torneo, fechas, límite de equipos y preferencias de horario.
- **Formulario de inscripción personalizable**: el organizador define las preguntas y los equipos responden al solicitar plaza.
- Estados del torneo (`inscripcion_abierta`, `en_curso`, `acabado`, etc.).
- Gestión de solicitudes de participación y decisión del organizador.
- Generación automática de enfrentamientos y calendario según el formato del torneo.
- Clasificación, jornadas, rondas, brackets y designación de campeón.

### Partidos y arbitraje

- Calendario de partidos con fecha, hora y lugar.
- Asignación de árbitros a torneos y detección de conflictos de horario.
- Registro de puntuaciones por parte del árbitro, junto con un **acta** del partido.
- Recálculo automático de la clasificación y del **ELO** de los equipos tras cada resultado.

### Estadísticas y predicciones

- Historial de ELO por equipo y evolución en gráficas.
- Ranking de equipos dentro de una categoría.
- Predicción de resultados mediante un modelo basado en ELO (y Bradley-Terry para partidos con más de dos participantes).
- Página de inicio con estadísticas globales, categorías y torneos próximos o en curso.
- Pestaña **Destacados** con el equipo con mejor ELO de cada categoría.

### Interfaz

- Aplicación Flutter con Material 3, temas claro y oscuro, animaciones y gráficas.
- Navegación principal mediante pestañas: Inicio, Torneos, Categorías, Destacados, Estadísticas y Calendario.
- Pantallas específicas de detalle de torneo, creación de torneo, perfil y notificaciones.
- Cliente HTTP centralizado que interpreta el contrato de respuesta común del backend.

---

## Tecnologías

| Capa | Tecnologías |
|---|---|
| **Frontend** | Flutter, Dart, Material 3, `http`, `shared_preferences`, `fl_chart`, `table_calendar`, `image_picker`, `file_picker`, `google_fonts`, `flutter_animate` |
| **Backend** | Node.js 20, Express 4, PostgreSQL (`pg`), JWT (`jsonwebtoken`), Multer, CORS |
| **Base de datos** | PostgreSQL 15, esquema relacional con campos `JSONB` para datos flexibles |
| **Predicciones** | Python 3 (modelo ELO / Bradley-Terry, sin dependencias externas) |
| **Infraestructura** | Docker, Docker Compose |
| **Pruebas** | Mocha + scripts de integración y peticiones `curl` de ejemplo |

---

## Arquitectura

![Arquitectura de Torneando](docs/arquitectura.png)

El backend sigue una separación por capas:

- **`routes`**: definición de endpoints y middlewares por recurso.
- **`controllers`**: validación de peticiones y construcción de respuestas.
- **`services`**: lógica de negocio y consultas SQL.
- **`db`**: pool de conexiones a PostgreSQL.
- **`middleware`**: autenticación JWT, subida de archivos, manejo de errores y 404.

El frontend sigue una organización **feature-first**: cada dominio funcional agrupa sus modelos (`domain`), clientes de API (`data`) y widgets propios (`widgets`), mientras que `screens` contiene las pantallas y la estructura de navegación.

---

## Estructura del repositorio

```text
.
├── back/                        # API REST Node.js/Express
│   ├── nada.js                  # Punto de entrada del servidor
│   └── src/
│       ├── app.js               # Configuración de Express y middlewares
│       ├── controllers/         # Controladores por recurso
│       ├── db/                  # Pool de PostgreSQL
│       ├── middleware/          # JWT, subidas, errores, 404
│       ├── routes/              # Rutas de la API v1
│       ├── services/            # Lógica de negocio y SQL
│       └── utils/               # Utilidades y errores de aplicación
│
├── Backend/
│   └── BD/                      # Esquema, seeds y scripts SQL auxiliares
│       ├── bdr                  # Esquema completo de la base de datos
│       ├── seed.sql             # Datos de ejemplo (usuarios, torneos, etc.)
│       └── *.sql                # Scripts de demo, pruebas y migraciones puntuales
│
├── front/                       # Aplicación Flutter
│   ├── lib/
│   │   ├── main.dart            # Entrada y temas de la aplicación
│   │   ├── api/                 # Cliente HTTP genérico y contrato de respuesta
│   │   ├── features/            # Módulos por dominio (torneos, equipos, ...)
│   │   ├── peticion/            # Configuración de API y peticiones de auth
│   │   ├── screens/             # Pantallas, pestañas y navegación principal
│   │   └── state/               # Auth, almacenamiento de JWT y tema
│   ├── pubspec.yaml
│   └── android/ ios/ web/ ...   # Plataformas soportadas por Flutter
│
├── python/
│   ├── nada.py                  # Cliente Python de apoyo para probar la API
│   └── prediccion.py            # Predicciones ELO / Bradley-Terry
│
├── test/                        # Pruebas manuales: Mocha, SQL y peticiones curl
├── Dockerfile                   # Imagen del backend
├── docker-compose.yml           # Backend + PostgreSQL con esquema y seed
├── package.json                 # Dependencias y scripts del backend
└── README.md
```

> Nota: `back/` contiene el código de la API y `Backend/BD/` únicamente los scripts de base de datos.

---

## Modelo de datos

El esquema está diseñado para que una misma aplicación sirva para deportes muy distintos, no solo para enfrentamientos 1 contra 1.

**Identidad y roles**

- `usuario`: cuenta, credenciales y datos de perfil.
- `equipo`: nombre, descripción, ELO e icono.
- `pertenece`: jugadores miembros de un equipo, con fecha de alta y baja.
- `entrenador_equipo`: entrenadores de un equipo.
- `solicitud_equipo`: solicitudes de ingreso a un equipo y su estado.
- `invitacion` y `notificacion`: invitaciones a equipos/torneos y avisos a usuarios.

**Competición**

- `tipo_torneo` y `categoria`: catálogos de formatos y disciplinas.
- `categoria_tipo_torneo`: qué formatos admite cada categoría.
- `torneo`: datos generales, estado, formulario de inscripción (`encuesta` en `JSONB`), norma de puntuación y preferencias de horario.
- `participacion_torneo_equipo`: inscripción de un equipo en un torneo, estado y puntuación acumulada.
- `partido`: fecha, lugar, estado, jornada, ronda, orden y enlace al partido siguiente del bracket.
- `participacion_partido`: equipos que compiten en un partido y puntos obtenidos.
- `arbitro_torneo` y `arbitro_partido`: árbitros asignados y acta del encuentro (`JSONB`).

**Histórico**

- `historial_elo`: registro de cada variación de ELO de un equipo, con fecha y descripción.

---

## Formatos de torneo

La generación de enfrentamientos se adapta al tipo de torneo y al campo `categoria.participantes_por_partida`:

| Formato | Descripción |
|---|---|
| **Liga** | Todos contra todos. Genera jornadas y, si hay 2 participantes por partido, round robin con ida y vuelta. Con más participantes por partido agrupa en jornadas rotativas. |
| **Eliminación directa** | Bracket clásico: el perdedor queda eliminado y el ganador avanza de ronda. |
| **Eliminación por serie** | Varias series por ronda; clasifican los mejores según la norma de puntuación. |
| **Serie + final (con tiempos)** | Series clasificatorias y final; permite ordenar por puntos o por tiempo. |
| **Eliminatorias por rondas** | Rondas sucesivas con clasificación por serie y plazas extra para los mejores globales. |
| **Eliminación progresiva** | En cada ronda se elimina un porcentaje de los peores hasta quedar un campeón. |

La norma de puntuación (`torneo.norma_puntuacion`) es configurable. Se admiten formatos como:

- `3-1-0` para liga (victoria-empate-derrota).
- `modo=posiciones;pos1=10;pos2=6;pos3=4;...` para competiciones por posiciones.
- `victoria=3;empate=1;derrota=0` como formato explícito.

Los endpoints principales de generación y avance son:

```text
POST /api/v1/torneos/:idTorneo/generar-enfrentamientos
POST /api/v1/torneos/:idTorneo/bracket/eliminacion/generar
POST /api/v1/torneos/:idTorneo/bracket/eliminacion/avanzar
```

---

## Sistema ELO y predicciones

Cada equipo parte de un ELO inicial de `1200`. Cuando un árbitro registra el resultado de un partido:

1. Se actualizan los puntos de `participacion_partido`.
2. Se recalcula la puntuación acumulada del torneo.
3. Se guarda el acta del partido, si se envía.
4. Se ajusta el ELO de los equipos comparando su rendimiento esperado con el real.
5. Se registra el cambio en `historial_elo`.

El cálculo usa la fórmula estándar de ELO (`K = 32`) y, para partidos con más de dos equipos, una comparación por pares (pairwise) que estima la posición esperada y la posición real de cada participante.

La predicción de un partido está disponible en:

```text
GET /api/v1/partidos/:id/prediccion
```

El backend obtiene el ELO histórico de los equipos a la fecha del partido y ejecuta `python/prediccion.py` como proceso externo. Para dos equipos se usa la probabilidad ELO habitual; para más de dos, un modelo Bradley-Terry equivalente.

El script también puede usarse directamente:

```bash
# Predicción a partir de los ELO actuales de dos equipos (con la API en marcha)
python python/prediccion.py --equipos 1 2

# Predicción indicando ELOs manualmente y una fecha de corte
python python/prediccion.py --elos 1450 1320 --fecha 2026-05-18T20:30:00Z
```

---

## API REST

- **URL base:** `http://localhost:3000/api/v1`
- **Health check:** `GET http://localhost:3000/health`
- **Formato:** JSON. Las subidas de imágenes usan `multipart/form-data`.
- **Autenticación:** `Authorization: Bearer <token>` en las rutas protegidas (perfil, actualización de torneos, solicitudes de equipos, etc.).

### Contrato de respuesta

Éxito:

```json
{
  "ok": true,
  "data": {},
  "meta": null
}
```

Error:

```json
{
  "ok": false,
  "error": {
    "message": "descripción del error",
    "details": null
  }
}
```

### Recursos principales

| Recurso | Endpoints destacados |
|---|---|
| **Usuarios** | `POST /usuarios/register`, `POST /usuarios/login`, `GET /usuarios`, `GET /usuarios/:id`, `PUT /usuarios/me`, `POST /usuarios/me/profile-pic`, `GET /usuarios/:id/calendario` |
| **Categorías** | `GET /categorias`, `GET /categorias/:id/icono`, `POST /categorias`, `GET /categorias/:id/tipos-torneo` |
| **Equipos** | Listado, detalle, creación y actualización de equipos; `GET /equipos/:id/elo-historial`, `GET/POST /equipos/:id/solicitudes`, `PATCH /equipos/solicitudes/:idSolicitudEquipo/decision` |
| **Tipos de torneo** | `GET /tipos-torneo` |
| **Torneos** | CRUD, `GET /torneos/:id/clasificacion`, `GET /torneos/:id/partidos`, `GET /torneos/:id/participaciones`, formulario y solicitudes, generación de enfrentamientos |
| **Partidos** | CRUD, `GET /partidos/:id/prediccion`, `POST /partidos/:id/puntuaciones` |
| **Participaciones** | CRUD y `PATCH /participaciones/:id/decision` |
| **Estadísticas** | `GET /estadisticas/equipos-usuario/:idUsuario`, `GET /estadisticas/elo-historial/:idUsuario`, `GET /estadisticas/ranking/:idUsuario` |
| **Invitaciones** | Crear invitaciones, consultar pendientes, aceptar y rechazar |
| **Notificaciones** | Crear, consultar por usuario, marcar como leída y eliminar |
| **Home** | `GET /home` con estadísticas, categorías y torneos próximos o en curso |

### Ejemplos rápidos

Iniciar sesión con un usuario de ejemplo:

```bash
curl -X POST http://localhost:3000/api/v1/usuarios/login \
  -H "Content-Type: application/json" \
  -d '{"correo":"organizador@app.com","password":"password123"}'
```

Listado de 10 torneos:

```bash
curl "http://localhost:3000/api/v1/torneos?limit=10&offset=0"
```

Registrar las puntuaciones de un partido:

```bash
curl -X POST http://localhost:3000/api/v1/partidos/1/puntuaciones \
  -H "Content-Type: application/json" \
  -d '{
    "id_arbitro_torneo": 1,
    "acta": { "observaciones": "Partido sin incidencias" },
    "puntuaciones": [
      { "id_participacion_equipo": 1, "punto": 3 },
      { "id_participacion_equipo": 2, "punto": 1 }
    ]
  }'
```

---

## Puesta en marcha

### Requisitos

- Docker y Docker Compose.
- Flutter SDK (versión de Dart `^3.11.3`, véase `front/pubspec.yaml`).
- Python 3 (solo necesario para las predicciones).

### Backend + base de datos

```bash
docker compose up --build -d
```

Esto levanta:

- PostgreSQL en el puerto `5432`, cargando automáticamente el esquema (`Backend/BD/bdr`) y los datos de ejemplo (`Backend/BD/seed.sql`).
- La API Node.js en el puerto `3000`.

El frontend Flutter no se incluye en `docker-compose`; se ejecuta por separado (ver más abajo).

Comprobar que todo funciona:

```bash
curl http://localhost:3000/health
```

Respuesta esperada:

```json
{ "ok": true, "data": { "status": "ok", "db": "connected" } }
```

El seed incluye usuarios de prueba, entre ellos:

```text
admin@app.com        / password123
organizador@app.com  / password123
```

Para recrear la base de datos desde cero (elimina los datos):

```bash
docker compose down -v
docker compose up --build -d
```

### Frontend

```bash
cd front
flutter pub get
flutter run -d chrome
```

La URL del backend se detecta automáticamente según la plataforma:

- Web: mismo host, puerto `3000`.
- Emulador de Android: `http://10.0.2.2:3000/api/v1`.
- Escritorio: `http://127.0.0.1:3000/api/v1`.

También se puede sobrescribir:

```bash
flutter run --dart-define=API_BASE_URL=http://localhost:3000/api/v1
```

### Backend sin Docker (alternativa opcional)

Con una instancia de PostgreSQL accesible (con el esquema y el seed ya cargados) y las variables de entorno `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD` y `DB_NAME` configuradas:

```bash
npm install
npm start
```

---

## Pruebas

El repositorio incluye pruebas y material de apoyo en `test/`:

- `test/test.js`: suite básica con Mocha.
- `test_*.js`: scripts de prueba de flujos concretos (fútbol, baloncesto, atletismo, eliminación...).
- `test_requests*.txt`: peticiones `curl` de ejemplo.
- `*.sql`: datos y escenarios preparados para probar torneos y ligas.

Ejecutar la suite de Mocha:

```bash
npm test
```

---

## Limitaciones y líneas de mejora

El proyecto se desarrolló en el marco de una asignatura y tiene margen de mejora, especialmente en lo relativo a robustez y despliegue:

- La autenticación JWT no está aplicada de forma uniforme: algunas rutas de gestión siguen siendo públicas.
- El esquema se asegura al arrancar mediante `ALTER TABLE ... IF NOT EXISTS`; lo ideal sería un sistema de migraciones versionadas.
- Algunas rutas de subida de archivos usan rutas absolutas y valores por defecto pensados para desarrollo.
- Las predicciones son un modelo estadístico basado en ELO, sin calibración con resultados históricos reales.
- Las pruebas son en su mayoría manuales o scripts de integración; no hay tests automáticos del frontend.
- No se incluye pipeline de CI/CD ni configuración de despliegue en producción.
