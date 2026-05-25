/**
 * Controlador de Usuarios
 * ======================
 * Maneja las peticiones HTTP relacionadas con usuarios: CRUD, calendario,
 * autenticación, gestión de perfil e imágenes.
 *
 */

const usuariosService = require("../services/usuarios.service");
const {
  ok,
  created,
  parsePositiveInt,
  parsePagination,
  requireFields,
  asyncHandler,
} = require("../utils/http");
const { AppError } = require("../utils/errors");

/**
 * Parsea una fecha en formato YYYY-MM-DD o devuelve null si está vacía.
 * Lanza AppError si el formato no es válido.
 * @param {*} value - Valor recibido.
 * @param {string} fieldName - Nombre del campo (para mensajes de error).
 * @returns {string|null}
 */
const parseDateYmdOrNull = (value, fieldName) => {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  if (typeof value !== "string") {
    throw new AppError(400, `${fieldName} debe ser un string YYYY-MM-DD`);
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new AppError(400, `${fieldName} debe tener formato YYYY-MM-DD`);
  }

  return value;
};

// -------------------------------------------
// CRUD Básico
// -------------------------------------------

/**
 * Lista usuarios con paginación y filtros opcionales.
 * Solo permite uno de los filtros: q (búsqueda general), email o username.
 */
const listUsuarios = asyncHandler(async (req, res) => {
  const { limit, offset } = parsePagination(req.query);
  const { q, email, username } = req.query;
  // Validar que solo uno de q, email, username esté presente
  const filters = [q, email, username].filter((v) => v !== undefined && v !== null);
  if (filters.length > 1) {
    throw new AppError(400, "Solo se puede usar uno de 'q', 'email' o 'username'");
  }
  const data = await usuariosService.listUsuarios({
    limit,
    offset,
    q,
    email,
    username,
  });

  ok(res, data, { limit, offset, count: data.length });
});

/**
 * Obtiene un usuario por su ID.
 */
const getUsuarioById = asyncHandler(async (req, res) => {
  const idUsuario = parsePositiveInt(req.params.id, "id");
  const data = await usuariosService.getUsuarioById(idUsuario);

  if (!data) {
    throw new AppError(404, "Usuario no encontrado");
  }

  ok(res, data);
});

/**
 * Crea un nuevo usuario. Requiere correo, nombre_usuario y password.
 */
const createUsuario = asyncHandler(async (req, res) => {
  requireFields(req.body, ["correo", "nombre_usuario", "password"]);
  const data = await usuariosService.createUsuario(req.body);
  created(res, data);
});

/**
 * Actualiza un usuario por ID. Solo se modifican los campos enviados.
 */
const updateUsuario = asyncHandler(async (req, res) => {
  const idUsuario = parsePositiveInt(req.params.id, "id");
  const data = await usuariosService.updateUsuario(idUsuario, req.body || {});

  if (!data) {
    throw new AppError(404, "Usuario no encontrado");
  }

  ok(res, data);
});

/**
 * Elimina un usuario por ID.
 */
const deleteUsuario = asyncHandler(async (req, res) => {
  const idUsuario = parsePositiveInt(req.params.id, "id");
  const deleted = await usuariosService.deleteUsuario(idUsuario);

  if (!deleted) {
    throw new AppError(404, "Usuario no encontrado");
  }

  ok(res, { deleted: true });
});

// -------------------------------------------
// Calendario del usuario
// -------------------------------------------

/**
 * Devuelve el calendario de partidos del usuario basado en los equipos actuales.
 * Filtros opcionales: desde, hasta (fecha) y estado.
 */
const getCalendarioUsuario = asyncHandler(async (req, res) => {
  const idUsuario = parsePositiveInt(req.params.idUsuario, "idUsuario");
  const { limit, offset } = parsePagination(req.query);

  const desde = parseDateYmdOrNull(req.query.desde, "desde");
  const hasta = parseDateYmdOrNull(req.query.hasta, "hasta");
  const estado = req.query.estado ? String(req.query.estado) : null;

  const partidos = await usuariosService.getCalendarioUsuario({
    idUsuario,
    desde,
    hasta,
    estado,
    limit,
    offset,
  });

  ok(
    res,
    {
      usuario_id: idUsuario,
      desde,
      hasta,
      partidos,
      total: partidos.length,
    },
    { limit, offset, count: partidos.length },
  );
});

// -------------------------------------------
// Autenticación y registro
// -------------------------------------------

/**
 * Registro de usuario (alias de createUsuario, pero ruta /register).
 */
const registerUsuario = asyncHandler(async (req, res) => {
  requireFields(req.body, ["correo", "nombre_usuario", "password"]);
  const data = await usuariosService.createUsuario(req.body);
  created(res, data);
});

/**
 * Inicio de sesión: devuelve datos del usuario y un token JWT.
 * La generación del token se hace directamente en el controlador.
 */
const jwt = require("jsonwebtoken"); // Importación en medio del archivo (debería estar al inicio)
const JWT_SECRET = process.env.JWT_SECRET || "supersecreto";

const loginUsuario = asyncHandler(async (req, res) => {
  requireFields(req.body, ["correo", "password"]);
  const data = await usuariosService.loginUsuario(req.body);
  if (!data) {
    throw new AppError(401, "Credenciales inválidas");
  }
  // Generar JWT con id_usuario y correo
  const token = jwt.sign(
    { id_usuario: data.id_usuario, correo: data.correo },
    JWT_SECRET,
    { expiresIn: "7d" }
  );
  ok(res, { usuario: data, token });
});

/**
 * Endpoint temporal de desarrollo: devuelve todos los datos del usuario autenticado.
 * Pendiente de eliminación.
 */
const pruebajwteliminarluego = asyncHandler(async (req, res) => {
  const userId = req.user.id_usuario;
  const data = await usuariosService.getUsuarioById(userId);
  if (!data) {
    throw new AppError(404, "Usuario no encontrado");
  }
  ok(res, data);
});

// -------------------------------------------
// Gestión de perfil del usuario autenticado
// -------------------------------------------

/**
 * Cambia la contraseña del usuario autenticado.
 */
const modifyPsswd = asyncHandler(async (req, res) => {
  requireFields(req.body, ["password"]);
  const userId = req.user.id_usuario;
  const data = await usuariosService.updateUsuario(userId, { password: req.body.password });
  if (!data) {
    throw new AppError(404, "Usuario no encontrado");
  }
  ok(res, { updated: true });
});

/**
 * Ruta para obtener la imagen de perfil del usuario (por idUsuario).
 * Si no tiene imagen personalizada o no existe, devuelve default.jpg.
 */
const getUsuarioProfilePic = async (req, res, next) => {
  try {
    const { idUsuario } = req.params;
    const { imgPath, notFound } = await usuariosService.getUsuarioProfilePicPath(idUsuario);
    if (notFound) {
      return res.status(404).json({ ok: false, error: { message: "Imagen de perfil no encontrada (ni default.jpg)" } });
    }
    res.sendFile(imgPath);
  } catch (err) {
    next(err);
  }
};

/**
 * Actualiza los datos del usuario autenticado (excepto id_usuario).
 */
const updateMe = asyncHandler(async (req, res) => {
  const idUsuario = req.user.id_usuario;
  const data = await usuariosService.updateMe(idUsuario, req.body);
  if (!data) {
    throw new AppError(404, "Usuario no encontrado");
  }
  ok(res, data);
});

// -------------------------------------------
// Gestión de imagen de perfil del usuario autenticado
// -------------------------------------------

/**
 * Sube una nueva foto de perfil y actualiza el campo fotoperfil en la BD.
 */
const uploadProfilePic = asyncHandler(async (req, res) => {
  const idUsuario = req.user.id_usuario;
  if (!req.file) {
    throw new AppError(400, "No se subió ninguna imagen");
  }
  const result = await usuariosService.uploadProfilePic(idUsuario, req.file.filename);
  ok(res, result);
});

/**
 * Elimina la foto de perfil: borra el archivo físico (si no es default.jpg)
 * y pone el campo fotoperfil a NULL.
 */
const deleteProfilePic = asyncHandler(async (req, res) => {
  const idUsuario = req.user.id_usuario;
  const result = await usuariosService.deleteProfilePic(idUsuario);
  if (!result) {
    throw new AppError(404, "Usuario no encontrado");
  }
  ok(res, result);
});

module.exports = {
  listUsuarios,
  getUsuarioById,
  createUsuario,
  updateUsuario,
  deleteUsuario,
  registerUsuario,
  loginUsuario,
  pruebajwteliminarluego,
  modifyPsswd,
  getCalendarioUsuario,
  getUsuarioProfilePic,
  updateMe,
  uploadProfilePic,
  deleteProfilePic,
};