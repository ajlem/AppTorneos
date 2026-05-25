/**
 * Servicio de Usuarios
 * ===================
 * Contiene la lógica de negocio y las consultas SQL para la gestión de usuarios.
 *
 * Funcionalidades:
 *  - Calendario de partidos del usuario (como jugador, árbitro y organizador)
 *  - Listado de usuarios con búsqueda por texto, email exacto o nombre de usuario exacto
 *  - Consulta de usuario por ID (sin contraseña)
 *  - Creación de usuario con contraseña hasheada (pgcrypto)
 *  - Login verificando credenciales con crypt
 *  - Actualización de usuario (correo, nombre de usuario y contraseña)
 *  - Eliminación de usuario
 */

const { pool } = require("../db/pool");

// -----------------------------------------------------------
// Calendario de partidos del usuario
// -----------------------------------------------------------

/**
 * Obtiene el calendario de partidos de un usuario en sus distintos roles:
 *  - Como jugador (a través de los equipos a los que pertenece actualmente)
 *  - Como árbitro (a través de la tabla arbitro_torneo)
 *  - Como organizador de torneos
 *
 * Devuelve para cada partido los equipos participantes y si el usuario
 * pertenece a cada uno de ellos.
 *
 * Filtros opcionales: desde, hasta (fecha), estado.
 * Paginación: limit, offset.
 */
const getCalendarioUsuario = async ({
  idUsuario,
  desde,
  hasta,
  estado,
  limit,
  offset,
}) => {
  const values = [idUsuario, limit, offset];
  const filters = [];

  if (desde) {
    values.push(desde);
    filters.push(`p.fecha_hora >= $${values.length}::date`);
  }

  if (hasta) {
    values.push(hasta);
    filters.push(`p.fecha_hora < ($${values.length}::date + INTERVAL '1 day')`);
  }

  if (estado) {
    values.push(estado);
    filters.push(`p.estado = $${values.length}`);
  }

  const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";

  const result = await pool.query(
    `WITH my_teams AS (
      SELECT pe.id_equipo
      FROM pertenece pe
      WHERE pe.id_usuario = $1
        AND pe.fecha_fin IS NULL
    ),
    my_jugador_partidos AS (
      SELECT DISTINCT pp.id_partido
      FROM participacion_partido pp
      JOIN participacion_torneo_equipo pte
        ON pte.id_participacion_equipo = pp.id_participacion_equipo
      WHERE pte.id_equipo IN (SELECT id_equipo FROM my_teams)
    ),
    my_arbitro AS (
      SELECT at.id_arbitro_torneo, at.id_torneo
      FROM arbitro_torneo at
      WHERE at.id_usuario = $1
    ),
    my_arbitro_partidos AS (
      SELECT DISTINCT p.id_partido
      FROM partido p
      JOIN my_arbitro ma ON ma.id_torneo = p.id_torneo
    ),
    my_organizador_torneos AS (
      SELECT t.id_torneo
      FROM torneo t
      WHERE t.id_organizador = $1
    ),
    my_organizador_partidos AS (
      SELECT DISTINCT p.id_partido
      FROM partido p
      WHERE p.id_torneo IN (SELECT id_torneo FROM my_organizador_torneos)
    ),
    my_roles AS (
      SELECT id_partido, true AS es_jugador, false AS es_arbitro, false AS es_organizador
      FROM my_jugador_partidos
      UNION ALL
      SELECT id_partido, false AS es_jugador, true AS es_arbitro, false AS es_organizador
      FROM my_arbitro_partidos
      UNION ALL
      SELECT id_partido, false AS es_jugador, false AS es_arbitro, true AS es_organizador
      FROM my_organizador_partidos
    ),
    my_partidos AS (
      SELECT
        id_partido,
        bool_or(es_jugador) AS es_jugador,
        bool_or(es_arbitro) AS es_arbitro,
        bool_or(es_organizador) AS es_organizador
      FROM my_roles
      GROUP BY id_partido
    )
    SELECT
      p.id_partido,
      p.id_torneo,
      t.nombre AS torneo_nombre,
      p.fecha_hora,
      p.lugar,
      p.estado,
      p.jornada,
      p.ronda,
      p.orden_ronda,
      mp.es_jugador,
      mp.es_arbitro,
      mp.es_organizador,
      myat.id_arbitro_torneo AS mi_id_arbitro_torneo,
      ar.arbitro_nombre,
      json_agg(
        json_build_object(
          'id_equipo', e.id_equipo,
          'id_participacion_equipo', pte_all.id_participacion_equipo,
          'nombre', e.nombre,
          'punto_partido', COALESCE(pp_all.punto, 0),
          'es_mi_equipo', (e.id_equipo IN (SELECT id_equipo FROM my_teams))
        )
        ORDER BY e.nombre
      ) AS equipos
    FROM my_partidos mp
    JOIN partido p ON p.id_partido = mp.id_partido
    JOIN torneo t ON t.id_torneo = p.id_torneo
    LEFT JOIN LATERAL (
      SELECT ma.id_arbitro_torneo
      FROM my_arbitro ma
      WHERE ma.id_torneo = p.id_torneo OR ma.id_torneo IS NULL
      ORDER BY CASE WHEN ma.id_torneo = p.id_torneo THEN 0 ELSE 1 END
      LIMIT 1
    ) myat ON true
    LEFT JOIN LATERAL (
      SELECT
        string_agg(u.nombre_usuario, ', ' ORDER BY u.nombre_usuario) AS arbitro_nombre
      FROM arbitro_partido ap
      JOIN arbitro_torneo at ON at.id_arbitro_torneo = ap.id_arbitro_torneo
      JOIN usuario u ON u.id_usuario = at.id_usuario
      WHERE ap.id_partido = p.id_partido
    ) ar ON true
    JOIN participacion_partido pp_all ON pp_all.id_partido = p.id_partido
    JOIN participacion_torneo_equipo pte_all
      ON pte_all.id_participacion_equipo = pp_all.id_participacion_equipo
    JOIN equipo e ON e.id_equipo = pte_all.id_equipo
    ${where}
    GROUP BY
      p.id_partido,
      p.id_torneo,
      t.nombre,
      p.fecha_hora,
      p.lugar,
      p.estado,
      p.jornada,
      p.ronda,
      p.orden_ronda,
      mp.es_jugador,
      mp.es_arbitro,
      mp.es_organizador,
      myat.id_arbitro_torneo,
      ar.arbitro_nombre
    ORDER BY p.fecha_hora ASC
    LIMIT $2 OFFSET $3`,
    values,
  );

  return result.rows;
};

// -----------------------------------------------------------
// CRUD de usuarios
// -----------------------------------------------------------

/**
 * Lista usuarios con paginación.
 * Permite búsqueda por texto (q), email exacto o nombre de usuario exacto.
 * Solo uno de los filtros puede estar presente (validado en el controlador).
 *
 * Si se busca por email o username, devuelve 0 o 1 resultado exacto.
 */
const listUsuarios = async ({ limit, offset, q, email, username }) => {
  const values = [limit, offset];
  let where = "";

  // Solo uno de q, email, username puede estar presente
  if (q) {
    values.push(`%${q}%`);
    where = `WHERE correo ILIKE $${values.length} OR nombre_usuario ILIKE $${values.length}`;
  } else if (email) {
    values.push(email);
    where = `WHERE LOWER(correo) = LOWER($${values.length})`;
  } else if (username) {
    values.push(username);
    where = `WHERE LOWER(nombre_usuario) = LOWER($${values.length})`;
  }

  const result = await pool.query(
    `SELECT id_usuario, correo, nombre_usuario
     FROM usuario
     ${where}
     ORDER BY id_usuario DESC
     LIMIT $1 OFFSET $2`,
    values,
  );

  // Si se busca por email o username, solo debe devolver 0 o 1 resultado exacto
  if (email || username) {
    return result.rows.length === 1 ? [result.rows[0]] : [];
  }
  return result.rows;
};

/**
 * Obtiene un usuario por su ID.
 * No devuelve la contraseña (password_hash) por seguridad.
 */
const getUsuarioById = async (idUsuario) => {
  const result = await pool.query(
    `SELECT id_usuario, correo, nombre_usuario, nombre, apellidos, fechanacimiento, genero, fotoperfil
     FROM usuario
     WHERE id_usuario = $1`,
    [idUsuario],
  );

  return result.rows[0] || null;
};

/**
 * Crea un nuevo usuario.
 * La contraseña se almacena hasheada usando la extensión pgcrypto de PostgreSQL.
 */
const createUsuario = async ({ correo, nombre_usuario, password }) => {
  const result = await pool.query(
    `INSERT INTO usuario (correo, nombre_usuario, password_hash)
     VALUES ($1, $2, crypt($3, gen_salt('bf')))
     RETURNING id_usuario, correo, nombre_usuario`,
    [correo, nombre_usuario, password],
  );

  return result.rows[0];
};

/**
 * Verifica las credenciales de un usuario (login).
 * Compara la contraseña proporcionada con el hash almacenado usando crypt.
 */
const loginUsuario = async ({ correo, password }) => {
  const result = await pool.query(
    `SELECT id_usuario, correo, nombre_usuario
     FROM usuario
     WHERE correo = $1 AND password_hash = crypt($2, password_hash)`,
    [correo, password]
  );
  return result.rows[0] || null;
};

/**
 * Actualiza los datos de un usuario.
 * Solo permite cambiar correo, nombre_usuario y password.
 * La contraseña se actualiza con un nuevo hash si se proporciona.
 *
 */
const updateUsuario = async (idUsuario, payload) => {
  const fields = [];
  const values = [];

  if (payload.correo !== undefined) {
    values.push(payload.correo);
    fields.push(`correo = $${values.length}`);
  }

  if (payload.nombre_usuario !== undefined) {
    values.push(payload.nombre_usuario);
    fields.push(`nombre_usuario = $${values.length}`);
  }

  if (payload.password !== undefined) {
    values.push(payload.password);
    fields.push(`password_hash = crypt($${values.length}, gen_salt('bf'))`);
  }

  if (!fields.length) {
    return getUsuarioById(idUsuario);
  }

  values.push(idUsuario);

  const result = await pool.query(
    `UPDATE usuario
     SET ${fields.join(", ")}
     WHERE id_usuario = $${values.length}
     RETURNING id_usuario, correo, nombre_usuario`,
    values,
  );

  return result.rows[0] || null;
};

/**
 * Elimina un usuario físicamente de la base de datos.
 */
const deleteUsuario = async (idUsuario) => {
  const result = await pool.query(
    `DELETE FROM usuario
     WHERE id_usuario = $1
     RETURNING id_usuario`,
    [idUsuario],
  );

  return Boolean(result.rowCount);
};

const path = require("path");
const fs = require("fs");

const PROFILE_PICS_DIR = path.join(__dirname, "../../public/profile_pics");

/**
 * Devuelve la ruta absoluta de la imagen de perfil de un usuario.
 * Si no existe, devuelve la de default.jpg. Si tampoco existe, notFound=true.
 */
const getUsuarioProfilePicPath = async (idUsuario) => {
  const result = await pool.query(
    "SELECT fotoperfil FROM usuario WHERE id_usuario = $1",
    [idUsuario]
  );
  let filename = "default.jpg";
  if (result.rows.length > 0) {
    const foto = result.rows[0].fotoperfil;
    if (foto && foto !== "default.jpg") {
      filename = foto;
    }
  }
  const imgPath = path.join(PROFILE_PICS_DIR, filename);
  if (!fs.existsSync(imgPath)) {
    const defaultPath = path.join(PROFILE_PICS_DIR, "default.jpg");
    if (!fs.existsSync(defaultPath)) {
      return { notFound: true };
    }
    return { imgPath: defaultPath };
  }
  return { imgPath };
};

/**
 * Actualiza los datos del usuario autenticado (excepto id_usuario).
 * Permite correo, nombre_usuario, password, nombre, apellidos, fechanacimiento, genero.
 */
const updateMe = async (idUsuario, body) => {
  // Solo permitir campos válidos
  const camposPermitidos = [
    "correo",
    "nombre_usuario",
    "password",
    "nombre",
    "apellidos",
    "fechanacimiento",
    "genero"
  ];
  const payload = {};
  for (const campo of camposPermitidos) {
    if (body[campo] !== undefined) {
      payload[campo] = body[campo];
    }
  }
  // Validar fecha (simple, no estricta)
  if (payload.fechanacimiento && typeof payload.fechanacimiento === "string" && !/^\d{4}-\d{2}-\d{2}$/.test(payload.fechanacimiento)) {
    throw new Error("fechanacimiento debe tener formato YYYY-MM-DD");
  }
  const values = [
    payload.correo ?? null,
    payload.nombre_usuario ?? null,
    payload.password ?? null,
    payload.nombre ?? null,
    payload.apellidos ?? null,
    payload.fechanacimiento ?? null,
    payload.genero ?? null,
    idUsuario
  ];
  const data = await pool.query(
    `UPDATE usuario SET
      correo = COALESCE($1, correo),
      nombre_usuario = COALESCE($2, nombre_usuario),
      password_hash = COALESCE(CASE WHEN $3 IS NOT NULL THEN crypt($3, gen_salt('bf')) ELSE NULL END, password_hash),
      nombre = COALESCE($4, nombre),
      apellidos = COALESCE($5, apellidos),
      fechanacimiento = COALESCE($6, fechanacimiento),
      genero = COALESCE($7, genero)
    WHERE id_usuario = $8
    RETURNING id_usuario, correo, nombre_usuario, nombre, apellidos, fechanacimiento, genero, fotoperfil`,
    values
  );
  return data.rows[0] || null;
};

/**
 * Sube una nueva foto de perfil y actualiza el campo fotoperfil en la BD.
 */
const uploadProfilePic = async (idUsuario, filename) => {
  await pool.query(
    "UPDATE usuario SET fotoperfil = $1 WHERE id_usuario = $2",
    [filename, idUsuario]
  );
  return { updated: true, fotoperfil: filename };
};

/**
 * Elimina la foto de perfil: borra el archivo físico (si no es default.jpg)
 * y pone el campo fotoperfil a NULL.
 */
const deleteProfilePic = async (idUsuario) => {
  const result = await pool.query(
    "SELECT fotoperfil FROM usuario WHERE id_usuario = $1",
    [idUsuario]
  );
  if (!result.rows.length) {
    return null;
  }
  const filename = result.rows[0].fotoperfil;
  if (filename && filename !== "default.jpg") {
    const imgPath = path.join(PROFILE_PICS_DIR, filename);
    if (fs.existsSync(imgPath)) {
      fs.unlinkSync(imgPath);
    }
  }
  await pool.query(
    "UPDATE usuario SET fotoperfil = NULL WHERE id_usuario = $1",
    [idUsuario]
  );
  return { deleted: true };
};

module.exports = {
  listUsuarios,
  getUsuarioById,
  createUsuario,
  loginUsuario,
  getCalendarioUsuario,
  updateUsuario,
  deleteUsuario,
  getUsuarioProfilePicPath,
  updateMe,
  uploadProfilePic,
  deleteProfilePic,
};