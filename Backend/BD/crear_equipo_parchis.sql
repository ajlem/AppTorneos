-- Script: crear_equipo_parchis.sql
-- Objetivo:
-- 1) Crear (o reutilizar) un equipo de parchis para un torneo.
-- 2) Asignar usuario entrenador al equipo.
-- 3) Crear/actualizar la solicitud de ingreso del equipo al torneo (estado pendiente).
-- 4) Mostrar al final el usuario entrenador y el equipo asociado.

BEGIN;

WITH params AS (
  SELECT
    1::BIGINT AS p_id_torneo,
    'Parchis Masters'::VARCHAR(120) AS p_nombre_equipo,
    'Equipo de parchis para pruebas'::TEXT AS p_descripcion_equipo,
    1200::INTEGER AS p_elo_inicial,
    NULL::VARCHAR(255) AS p_correo_entrenador -- Si lo conoces, reemplaza NULL por el correo.
),

torneo_base AS (
  SELECT t.id_torneo, t.id_categoria, t.id_organizador
  FROM torneo t
  JOIN params p ON p.p_id_torneo = t.id_torneo
),

entrenador_elegido AS (
  SELECT
    COALESCE(
      (
        SELECT u.id_usuario
        FROM usuario u
        JOIN params p ON TRUE
        WHERE p.p_correo_entrenador IS NOT NULL
          AND u.correo = p.p_correo_entrenador
        LIMIT 1
      ),
      (SELECT tb.id_organizador FROM torneo_base tb),
      (SELECT u2.id_usuario FROM usuario u2 ORDER BY u2.id_usuario ASC LIMIT 1)
    ) AS id_usuario
),

equipo_upsert AS (
  INSERT INTO equipo (nombre, descripcion, elo, id_categoria)
  SELECT
    p.p_nombre_equipo,
    p.p_descripcion_equipo,
    p.p_elo_inicial,
    tb.id_categoria
  FROM params p
  JOIN torneo_base tb ON TRUE
  ON CONFLICT (nombre)
  DO UPDATE SET
    descripcion = EXCLUDED.descripcion,
    elo = EXCLUDED.elo,
    id_categoria = EXCLUDED.id_categoria
  RETURNING id_equipo, nombre, id_categoria
),

insert_pertenece AS (
  INSERT INTO pertenece (id_usuario, id_equipo, fecha_inicio, fecha_fin)
  SELECT ee.id_usuario, eu.id_equipo, CURRENT_DATE, NULL
  FROM entrenador_elegido ee
  CROSS JOIN equipo_upsert eu
  ON CONFLICT (id_usuario, id_equipo, fecha_inicio) DO NOTHING
  RETURNING id_pertenece
),

insert_entrenador AS (
  INSERT INTO entrenador_equipo (id_usuario, id_equipo, fecha_inicio, fecha_fin)
  SELECT ee.id_usuario, eu.id_equipo, CURRENT_DATE, NULL
  FROM entrenador_elegido ee
  CROSS JOIN equipo_upsert eu
  ON CONFLICT (id_usuario, id_equipo, fecha_inicio) DO NOTHING
  RETURNING id_entrenador
),

solicitud_torneo AS (
  INSERT INTO participacion_torneo_equipo (id_torneo, id_equipo, fecha, respuesta, estado, puntuacion)
  SELECT
    tb.id_torneo,
    eu.id_equipo,
    NOW(),
    jsonb_build_object('motivo', 'Solicitud inicial del equipo de parchis'),
    'pendiente',
    0
  FROM torneo_base tb
  CROSS JOIN equipo_upsert eu
  ON CONFLICT (id_torneo, id_equipo)
  DO UPDATE SET
    estado = 'pendiente',
    fecha = NOW(),
    respuesta = EXCLUDED.respuesta
  RETURNING id_participacion_equipo, id_torneo, id_equipo, estado
)

SELECT
  st.id_participacion_equipo,
  st.id_torneo,
  st.id_equipo,
  eu.nombre AS nombre_equipo,
  u.id_usuario AS entrenador_id_usuario,
  u.correo AS entrenador_correo,
  u.nombre_usuario AS entrenador_nombre_usuario,
  st.estado AS estado_solicitud
FROM solicitud_torneo st
JOIN equipo_upsert eu ON eu.id_equipo = st.id_equipo
JOIN entrenador_elegido ee ON TRUE
JOIN usuario u ON u.id_usuario = ee.id_usuario;

COMMIT;
