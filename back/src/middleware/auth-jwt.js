/**
 * Middleware de autenticación JWT
 * ===============================
 * Verifica la presencia de un token Bearer en la cabecera Authorization.
 * Si es válido, decodifica el payload y lo adjunta a req.user.
 * En caso contrario, devuelve 401.
 *
 * MEJORABLE (AUTH): La clave secreta tiene un valor por defecto inseguro para producción.
 */

const jwt = require("jsonwebtoken");
const JWT_SECRET = process.env.JWT_SECRET || "supersecreto";

/**
 * Verifica el token JWT.
 * Espera un header "Authorization: Bearer <token>".
 */
function authMiddleware(req, res, next) {
  const authHeader = req.headers["authorization"];
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ ok: false, error: { message: "Token requerido" } });
  }
  const token = authHeader.split(" ")[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;           // Se adjunta el payload completo al request
    next();
  } catch (err) {
    return res.status(401).json({ ok: false, error: { message: "Token inválido" } });
  }
}

module.exports = authMiddleware;