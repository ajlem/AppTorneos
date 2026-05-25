/**
 * Helpers HTTP
 * ============
 * Funciones reutilizables para controladores:
 * respuestas ok/created, parsing de enteros positivos, paginación,
 * verificación de campos requeridos y envoltura asíncrona para errores.
 */

const { AppError } = require("./errors");

/**
 * Respuesta exitosa 200 con datos y metadatos opcionales.
 * @param {Response} res - Objeto response de Express
 * @param {*} data - Datos a devolver
 * @param {*} meta - Metadatos (paginación, conteo, etc.)
 */
const ok = (res, data, meta) => {
  res.json({
    ok: true,
    data,
    meta: meta || null,
  });
};

/**
 * Respuesta 201 (creado) con datos.
 * @param {Response} res
 * @param {*} data
 */
const created = (res, data) => {
  res.status(201).json({
    ok: true,
    data,
  });
};

/**
 * Parsea y valida que un valor sea un entero positivo.
 * Lanza AppError 400 si falla.
 * @param {*} value - Valor a parsear (puede ser string)
 * @param {string} fieldName - Nombre del campo para el mensaje de error
 * @returns {number}
 */
const parsePositiveInt = (value, fieldName) => {
  const parsed = parseInt(value, 10);
  if (Number.isNaN(parsed) || parsed <= 0) {
    throw new AppError(400, `${fieldName} debe ser un entero positivo`);
  }
  return parsed;
};

/**
 * Extrae y valida los parámetros de paginación de la query string.
 * Límite por defecto 50, máximo 200. Offset mínimo 0.
 * @param {object} query - req.query
 * @returns {{ limit: number, offset: number }}
 */
const parsePagination = (query) => {
  const limit = query.limit ? parseInt(query.limit, 10) : 50;
  const offset = query.offset ? parseInt(query.offset, 10) : 0;

  if (Number.isNaN(limit) || limit < 1 || limit > 200) {
    throw new AppError(400, "limit debe estar entre 1 y 200");
  }

  if (Number.isNaN(offset) || offset < 0) {
    throw new AppError(400, "offset debe ser 0 o mayor");
  }

  return { limit, offset };
};

/**
 * Verifica que un objeto contenga todos los campos requeridos.
 * Campos vacíos ("") se consideran faltantes.
 * Lanza AppError 400 con la lista de campos faltantes.
 * @param {object} obj
 * @param {string[]} fields
 */
const requireFields = (obj, fields) => {
  const missing = fields.filter((field) => {
    const value = obj[field];
    return value === undefined || value === null || value === "";
  });

  if (missing.length) {
    throw new AppError(400, `Faltan campos requeridos: ${missing.join(", ")}`);
  }
};

/**
 * Envuelve un controlador asíncrono para capturar excepciones y pasarlas a next().
 * Evita tener que usar try/catch en cada controlador.
 * @param {Function} fn - Controlador async (req, res, next)
 * @returns {Function}
 */
const asyncHandler = (fn) => async (req, res, next) => {
  try {
    await fn(req, res, next);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  ok,
  created,
  parsePositiveInt,
  parsePagination,
  requireFields,
  asyncHandler,
};