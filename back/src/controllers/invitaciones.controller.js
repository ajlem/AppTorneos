/**
 * Controlador de Invitaciones
 * ===========================
 * Maneja la creación y gestión de invitaciones (genéricas, de árbitro a torneo,
 * de jugador a equipo) y su aceptación/rechazo.
 *
 * Cada creación de invitación genera automáticamente una notificación asociada.
 */

const invitacionesService = require("../services/invitaciones.service");
const notificacionesService = require("../services/notificaciones.service");
const { ok, created, asyncHandler, parsePositiveInt, requireFields } = require("../utils/http");
const { AppError } = require("../utils/errors");

/**
 * Crea una invitación genérica y la notificación correspondiente.
 * Requiere: tipo, id_usuario_invitado, id_usuario_invitador.
 * Opcionales: titulo, mensaje, datos (para personalizar la notificación).
 */
const crearInvitacion = asyncHandler(async (req, res) => {
  requireFields(req.body, ["tipo", "id_usuario_invitado", "id_usuario_invitador"]);
  const invitacion = await invitacionesService.crearInvitacion(req.body);
  // Se crea la notificación asociada automáticamente
  await notificacionesService.crearNotificacion({
    id_usuario_destino: req.body.id_usuario_invitado,
    tipo: req.body.tipo,
    titulo: req.body.titulo || "Tienes una invitación",
    mensaje: req.body.mensaje || "Tienes una invitación pendiente.",
    datos: { id_invitacion: invitacion.id_invitacion, ...req.body.datos }
  });
  created(res, invitacion);
});

/**
 * Obtiene las invitaciones pendientes para un usuario específico.
 * El ID de usuario se toma de los parámetros de la URL (idUsuario).
 *
 * MEJORABLE (AUTH): No verifica que el usuario autenticado sea el mismo que solicita la consulta.
 */
const obtenerPendientesPorUsuario = asyncHandler(async (req, res) => {
  const id_usuario_invitado = parsePositiveInt(req.params.idUsuario, "idUsuario");
  const invitaciones = await invitacionesService.obtenerInvitacionesPendientesPorUsuario(id_usuario_invitado);
  ok(res, invitaciones);
});

/**
 * Acepta una invitación por su ID.
 * MEJORABLE (AUTH): No verifica que el usuario autenticado sea el destinatario de la invitación.
 */
const aceptarInvitacion = asyncHandler(async (req, res) => {
  const idInvitacion = parsePositiveInt(req.params.idInvitacion, "idInvitacion");
  const invitacion = await invitacionesService.aceptarInvitacion(idInvitacion);
  if (!invitacion) throw new AppError(404, "Invitación no encontrada o ya gestionada");
  ok(res, invitacion);
});

/**
 * Rechaza una invitación por su ID.
 * MEJORABLE (AUTH): No verifica que el usuario autenticado sea el destinatario de la invitación.
 */
const rechazarInvitacion = asyncHandler(async (req, res) => {
  const idInvitacion = parsePositiveInt(req.params.idInvitacion, "idInvitacion");
  const invitacion = await invitacionesService.rechazarInvitacion(idInvitacion);
  if (!invitacion) throw new AppError(404, "Invitación no encontrada o ya gestionada");
  ok(res, invitacion);
});

// -------------------------------------------
// Invitaciones específicas (atajos con defaults)
// -------------------------------------------

/**
 * Invitación específica para árbitro de un torneo.
 * Fija tipo = "arbitro_torneo" y construye el objeto para el servicio.
 * Luego genera la notificación correspondiente.
 */
const invitarArbitro = asyncHandler(async (req, res) => {
  requireFields(req.body, ["id_torneo", "id_usuario_invitado", "id_usuario_invitador"]);
  const body = {
    tipo: "arbitro_torneo",
    id_torneo: req.body.id_torneo,
    id_usuario_invitado: req.body.id_usuario_invitado,
    id_usuario_invitador: req.body.id_usuario_invitador,
    datos: req.body.datos || {},
    titulo: req.body.titulo || "Invitación para ser árbitro",
    mensaje: req.body.mensaje || "Has sido invitado como árbitro a un torneo."
  };
  const invitacion = await invitacionesService.crearInvitacion(body);
  await notificacionesService.crearNotificacion({
    id_usuario_destino: body.id_usuario_invitado,
    tipo: body.tipo,
    titulo: body.titulo,
    mensaje: body.mensaje,
    datos: { id_invitacion: invitacion.id_invitacion, ...body.datos }
  });
  created(res, invitacion);
});

/**
 * Invitación específica para unirse a un equipo.
 * Fija tipo = "jugador_equipo" y construye el objeto para el servicio.
 * Luego genera la notificación correspondiente.
 */
const invitarJugadorEquipo = asyncHandler(async (req, res) => {
  requireFields(req.body, ["id_equipo", "id_usuario_invitado", "id_usuario_invitador"]);
  const body = {
    tipo: "jugador_equipo",
    id_equipo: req.body.id_equipo,
    id_usuario_invitado: req.body.id_usuario_invitado,
    id_usuario_invitador: req.body.id_usuario_invitador,
    datos: req.body.datos || {},
    titulo: req.body.titulo || "Invitación para unirte al equipo",
    mensaje: req.body.mensaje || "Has sido invitado a un equipo."
  };
  const invitacion = await invitacionesService.crearInvitacion(body);
  await notificacionesService.crearNotificacion({
    id_usuario_destino: body.id_usuario_invitado,
    tipo: body.tipo,
    titulo: body.titulo,
    mensaje: body.mensaje,
    datos: { id_invitacion: invitacion.id_invitacion, ...body.datos }
  });
  created(res, invitacion);
});

module.exports = {
  crearInvitacion,
  aceptarInvitacion,
  rechazarInvitacion,
  invitarArbitro,
  invitarJugadorEquipo,
  obtenerPendientesPorUsuario,
};