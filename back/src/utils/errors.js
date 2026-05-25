/**
 * Utilidades de errores
 * =====================
 * Define una clase AppError para errores controlados de aplicación
 * y una función para traducir errores de PostgreSQL a AppError.
 */

/**
 * Clase para errores de aplicación con código HTTP y detalles opcionales.
 * Extiende Error nativo.
 */
class AppError extends Error {
  constructor(statusCode, message, details) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
  }
}

/**
 * Intenta mapear un error de base de datos (PostgreSQL) a una AppError.
 * Solo maneja algunos códigos comunes:
 *   - 23505: unique_violation (conflicto 409)
 *   - 23503: foreign_key_violation (referencia inválida 400)
 *   - 22P02: invalid_text_representation (tipo de dato inválido 400)
 * Si no reconoce el código, devuelve null para que el error handler lo trate como 500.
 *
 * @param {Error} error - Error lanzado por pg
 * @returns {AppError|null}
 */
const mapDatabaseError = (error) => {
  if (!error || !error.code) {
    return null;
  }

  if (error.code === "23505") {
    return new AppError(409, "Conflicto: el recurso ya existe", {
      dbCode: error.code,
      detail: error.detail,
      constraint: error.constraint,
    });
  }

  if (error.code === "23503") {
    return new AppError(400, "Referencia invalida: clave foranea no valida", {
      dbCode: error.code,
      detail: error.detail,
      constraint: error.constraint,
    });
  }

  if (error.code === "22P02") {
    return new AppError(400, "Tipo de dato invalido", {
      dbCode: error.code,
      detail: error.detail,
    });
  }

  return null;
};

module.exports = {
  AppError,
  mapDatabaseError,
};