-- Añadir dos usuarios y vincularlos a sus equipos (Real Madrid y Parchís)

-- Insertar usuarios solo si no existen (no requiere constraint UNIQUE)
INSERT INTO usuario (correo, nombre_usuario, password_hash, nombre, apellidos)
SELECT v.email, v.username, crypt(v.pw, gen_salt('bf')), v.name, v.surname
FROM (VALUES
	('madrid_player@app.com', 'madrid_player', 'password123', 'Jugador', 'Real'),
	('parchis_player@app.com', 'parchis_player', 'password123', 'Jugador', 'Parchís')
) AS v(email, username, pw, name, surname)
WHERE NOT EXISTS (SELECT 1 FROM usuario u WHERE u.correo = v.email);

-- Vincular usuario de Real Madrid con el equipo 'Real Madrid CF'
INSERT INTO pertenece (id_usuario, id_equipo, fecha_inicio)
SELECT u.id_usuario, e.id_equipo, CURRENT_DATE
FROM usuario u
JOIN equipo e ON e.nombre = 'Real Madrid CF'
WHERE u.correo = 'madrid_player@app.com'
	AND NOT EXISTS (
		SELECT 1 FROM pertenece p
		WHERE p.id_usuario = u.id_usuario AND p.id_equipo = e.id_equipo AND p.fecha_fin IS NULL
	);

-- Vincular usuario de Parchís con el equipo 'Equipo Parchís A'
INSERT INTO pertenece (id_usuario, id_equipo, fecha_inicio)
SELECT u.id_usuario, e.id_equipo, CURRENT_DATE
FROM usuario u
JOIN equipo e ON e.nombre = 'Equipo Parchís A'
WHERE u.correo = 'parchis_player@app.com'
	AND NOT EXISTS (
		SELECT 1 FROM pertenece p
		WHERE p.id_usuario = u.id_usuario AND p.id_equipo = e.id_equipo AND p.fecha_fin IS NULL
	);

-- Verificación rápida
SELECT '=== RR: Usuarios añadidos y vinculados ===' AS info;
SELECT u.correo, e.nombre AS equipo
FROM pertenece p
JOIN usuario u ON u.id_usuario = p.id_usuario
JOIN equipo e ON e.id_equipo = p.id_equipo
WHERE u.correo IN ('madrid_player@app.com', 'parchis_player@app.com');