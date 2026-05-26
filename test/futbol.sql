-- Script de setup para Liga Futbol Test
-- Script autónomo: crea lo necesario para un torneo de fútbol 1 vs 1.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- =====================================================
-- Catálogos mínimos para fútbol 1 vs 1
-- =====================================================

INSERT INTO categoria (nombre, participantes_por_partida, norma, descripcion)
VALUES ('Fútbol 11', 2, '3-1-0', 'Partidos 1 vs 1')
ON CONFLICT (nombre) DO UPDATE SET
  participantes_por_partida = EXCLUDED.participantes_por_partida,
  norma = EXCLUDED.norma,
  descripcion = EXCLUDED.descripcion;

INSERT INTO tipo_torneo (nombre, descripcion)
VALUES ('Liga', 'Torneo de liga (todos contra todos)')
ON CONFLICT (nombre) DO NOTHING;

INSERT INTO categoria_tipo_torneo (id_categoria, id_tipo_torneo)
SELECT c.id_categoria, tt.id_tipo_torneo
FROM categoria c
JOIN tipo_torneo tt ON tt.nombre = 'Liga'
WHERE c.nombre = 'Fútbol 11'
ON CONFLICT (id_categoria, id_tipo_torneo) DO NOTHING;

-- =====================================================
-- Usuarios mínimos
-- =====================================================

INSERT INTO usuario (correo, nombre_usuario, password_hash, nombre, apellidos)
VALUES
  ('admin@app.com', 'admin', crypt('password123', gen_salt('bf')), 'Admin', 'Sistema'),
  ('organizador@app.com', 'organizador_principal', crypt('password123', gen_salt('bf')), 'Arturo', 'Organizador'),
  ('arbitro1@app.com', 'arbitro_1', crypt('password123', gen_salt('bf')), 'Ref', 'Uno')
ON CONFLICT (correo) DO NOTHING;

-- =====================================================
-- Equipos de fútbol 1 vs 1
-- =====================================================

INSERT INTO equipo (nombre, descripcion, elo, id_categoria)
SELECT v.nombre, v.descripcion, v.elo, c.id_categoria
FROM (
  VALUES
    ('Real Madrid CF', 'Club de fútbol histórico', 1400),
    ('FC Barcelona', 'Club catalán de fútbol', 1400),
    ('Atlético Madrid', 'Colchoneros de Madrid', 1350),
    ('Valencia CF', 'Club de la región Valencia', 1300),
    ('Sevilla FC', 'Club sevillano', 1300),
    ('Athletic Bilbao', 'Club vasco', 1250),
    ('Villarreal CF', 'Submarino Amarillo', 1250),
    ('Real Sociedad', 'Club vasco del norte', 1250)
) AS v(nombre, descripcion, elo)
JOIN categoria c ON c.nombre = 'Fútbol 11'
ON CONFLICT (nombre) DO NOTHING;

-- =====================================================
-- Torneo: Liga abierta de fútbol
-- =====================================================

INSERT INTO torneo (
  nombre,
  descripcion,
  fecha_inicio,
  fecha_fin,
  estado,
  limite_equipos,
  id_categoria,
  id_tipo_torneo,
  id_organizador,
  norma_puntuacion,
  tipo_generacion_enfrentamientos,
  preferencia_horario
)
SELECT
  'Liga Futbol Test',
  'Liga de fútbol 1 vs 1 para pruebas de Mocha',
  NOW() + INTERVAL '2 days',
  NOW() + INTERVAL '45 days',
  'inscripcion_abierta',
  8,
  c.id_categoria,
  tt.id_tipo_torneo,
  u.id_usuario,
  '3-1-0',
  'balanceada',
  '{"dias": ["lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo"], "hora_inicio": "20:00"}'::jsonb
FROM categoria c
JOIN tipo_torneo tt ON tt.nombre = 'Liga'
JOIN usuario u ON u.correo = 'organizador@app.com'
WHERE c.nombre = 'Fútbol 11'
ON CONFLICT (nombre, id_categoria, id_tipo_torneo) DO UPDATE SET
  descripcion = EXCLUDED.descripcion,
  fecha_inicio = EXCLUDED.fecha_inicio,
  fecha_fin = EXCLUDED.fecha_fin,
  estado = EXCLUDED.estado,
  limite_equipos = EXCLUDED.limite_equipos,
  id_organizador = EXCLUDED.id_organizador,
  norma_puntuacion = EXCLUDED.norma_puntuacion,
  tipo_generacion_enfrentamientos = EXCLUDED.tipo_generacion_enfrentamientos,
  preferencia_horario = EXCLUDED.preferencia_horario;

-- =====================================================
-- Participaciones en el torneo
-- =====================================================

INSERT INTO participacion_torneo_equipo (id_torneo, id_equipo, estado, puntuacion)
SELECT t.id_torneo, e.id_equipo, 'jugando', 0
FROM torneo t
JOIN equipo e ON e.id_categoria = t.id_categoria
WHERE t.nombre = 'Liga Futbol Test'
  AND e.nombre IN (
    'Real Madrid CF',
    'FC Barcelona',
    'Atlético Madrid',
    'Valencia CF',
    'Sevilla FC',
    'Athletic Bilbao',
    'Villarreal CF',
    'Real Sociedad'
  )
ON CONFLICT (id_torneo, id_equipo) DO UPDATE SET
  estado = 'jugando';

-- Árbitro asignado al torneo
INSERT INTO arbitro_torneo (id_usuario, id_torneo)
SELECT u.id_usuario, t.id_torneo
FROM usuario u
JOIN torneo t ON t.nombre = 'Liga Futbol Test'
WHERE u.correo = 'arbitro1@app.com'
ON CONFLICT (id_usuario, id_torneo) DO NOTHING;

-- =====================================================
-- Verificación
-- =====================================================

SELECT '=== LIGA FUTBOL TEST ===' AS info;

SELECT t.nombre,
       t.estado,
       tt.nombre AS tipo_torneo,
       c.nombre AS categoria,
       COUNT(pte.id_participacion_equipo) AS equipos
FROM torneo t
JOIN tipo_torneo tt ON tt.id_tipo_torneo = t.id_tipo_torneo
JOIN categoria c ON c.id_categoria = t.id_categoria
LEFT JOIN participacion_torneo_equipo pte ON pte.id_torneo = t.id_torneo
WHERE t.nombre = 'Liga Futbol Test'
GROUP BY t.id_torneo, tt.nombre, c.nombre;

SELECT u.correo, t.nombre AS torneo, at.id_arbitro_torneo
FROM arbitro_torneo at
JOIN usuario u ON u.id_usuario = at.id_usuario
JOIN torneo t ON t.id_torneo = at.id_torneo
WHERE t.nombre = 'Liga Futbol Test';
