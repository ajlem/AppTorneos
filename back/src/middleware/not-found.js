/**
 * Middleware 404 – Ruta no encontrada
 * ====================================
 * Debe colocarse al final de todas las rutas.
 * Responde con un error 404 estándar.
 */

const notFound = (_req, res) => {
  res.status(404).json({
    ok: false,
    error: {
      message: "Ruta no encontrada",
      details: null,
    },
  });
};

module.exports = { notFound };