/**
 * Controlador de Notificaciones
 * =============================
 * Maneja la creación, consulta, marcado como leída y eliminación de notificaciones.
 * La mayoría de las operaciones se apoyan en notificaciones.service.js.
 */

const notificacionesService = require("../services/notificaciones.service");
const { ok, created, asyncHandler, parsePositiveInt } = require("../utils/http");
const { AppError } = require("../utils/errors");

/**
 * Crea una nueva notificación.
 * Espera los campos necesarios en el cuerpo de la petición.
 */
const crearNotificacion = asyncHandler(async (req, res) => {
  const data = await notificacionesService.crearNotificacion(req.body);
  created(res, data);
});

/**
 * Obtiene las notificaciones de un usuario específico.
 * Permite filtrar opcionalmente por tipo y estado de lectura (leida).
 * 
 * NOTA: El parámetro 'leida' se pasa como string ("true"/"false") sin conversión a booleano.
 */
const getNotificacionesUsuario = asyncHandler(async (req, res) => {
  const idUsuario = parsePositiveInt(req.params.idUsuario, "idUsuario");
  
  // Construir objeto de filtros base
  const filtros = { id_usuario_destino: idUsuario };
  
  // Agregar filtros opcionales desde query string
  if (req.query.tipo) {
    filtros.tipo = req.query.tipo;
  }
  if (req.query.leida !== undefined) {
    filtros.leida = req.query.leida; // se pasa como string "true"/"false"
  }
  
  const data = await notificacionesService.getNotificaciones(filtros);
  ok(res, data);
});

/**
 * Obtiene notificaciones de forma genérica (sin asociar a un usuario concreto).
 * Los filtros se reciben directamente de la query string sin validación ni paginación.
 * Puede exponer información de otros usuarios si no hay control de acceso.
 */
const getNotificaciones = asyncHandler(async (req, res) => {
  const filtros = req.query; // tipo, leida, etc.
  const data = await notificacionesService.getNotificaciones(filtros);
  ok(res, data);
});

/**
 * Marca una notificación como leída.
 * Recibe el id de la notificación como parámetro de ruta.
 */
const marcarComoLeida = asyncHandler(async (req, res) => {
  const idNotificacion = parsePositiveInt(req.params.idNotificacion, "idNotificacion");
  const data = await notificacionesService.marcarComoLeida(idNotificacion);
  ok(res, data);
});

/**
 * Elimina una notificación.
 * Devuelve { deleted: true/false } según el resultado del servicio.
 */
const eliminarNotificacion = asyncHandler(async (req, res) => {
  const idNotificacion = parsePositiveInt(req.params.idNotificacion, "idNotificacion");
  const data = await notificacionesService.eliminarNotificacion(idNotificacion);
  ok(res, { deleted: !!data });
});

module.exports = {
  crearNotificacion,
  getNotificacionesUsuario,
  getNotificaciones,
  marcarComoLeida,
  eliminarNotificacion,
};