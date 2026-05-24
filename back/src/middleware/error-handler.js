/**
 * Manejador de errores global de Express
 * ======================================
 * Captura cualquier error lanzado en la cadena de middleware/controladores.
 * Si es una instancia de AppError, devuelve su código y mensaje.
 * Si es un error de base de datos, intenta mapearlo a un AppError.
 * En caso contrario, devuelve un 500 genérico.
 */

const { AppError, mapDatabaseError } = require("../utils/errors");

const errorHandler = (error, _req, res, _next) => {
  const mapped = mapDatabaseError(error);
  const finalError = mapped || error;

  if (finalError instanceof AppError) {
    return res.status(finalError.statusCode).json({
      ok: false,
      error: {
        message: finalError.message,
        details: finalError.details || null,
      },
    });
  }

  console.error("Unhandled error:", error);
  return res.status(500).json({
    ok: false,
    error: {
      message: "Error interno del servidor",
      details: process.env.NODE_ENV === "development" ? error.message : null,
    },
  });
};

module.exports = { errorHandler };