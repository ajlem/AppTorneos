/**
 * Controlador de Participaciones
 * ==============================
 * Gestiona las peticiones HTTP relacionadas con las participaciones de equipos
 * en torneos: altas, bajas, modificaciones, listados y gestión de solicitudes.
 *
 */

const participacionesService = require("../services/participaciones.service");
const notificacionesService = require("../services/notificaciones.service");
const {
  ok,
  created,
  parsePositiveInt,
  parsePagination,
  requireFields,
  asyncHandler,
} = require("../utils/http");
const { AppError } = require("../utils/errors");

// -------------------------------------------
// CRUD de participaciones
// -------------------------------------------

/**
 * Lista participaciones con paginación y filtros opcionales.
 * Filtros: torneoId, equipoId, estado.
 */
const listParticipaciones = asyncHandler(async (req, res) => {
  const { limit, offset } = parsePagination(req.query);
  const data = await participacionesService.listParticipaciones({
    limit,
    offset,
    torneoId: req.query.torneoId,
    equipoId: req.query.equipoId,
    estado: req.query.estado,
  });

  ok(res, data, { limit, offset, count: data.length });
});

/**
 * Obtiene una participación por su ID.
 */
const getParticipacionById = asyncHandler(async (req, res) => {
  const idParticipacion = parsePositiveInt(req.params.id, "id");
  const data =
    await participacionesService.getParticipacionById(idParticipacion);

  if (!data) {
    throw new AppError(404, "Participacion no encontrada");
  }

  ok(res, data);
});

/**
 * Crea una nueva participación. Requiere id_torneo e id_equipo.
 * No asigna automáticamente al organizador ni valida autoría.
 */
const createParticipacion = asyncHandler(async (req, res) => {
  requireFields(req.body, ["id_torneo", "id_equipo"]);
  const data = await participacionesService.createParticipacion(req.body);
  created(res, data);
});

/**
 * Actualiza una participación existente.
 * No se realiza verificación de autorización.
 */
const updateParticipacion = asyncHandler(async (req, res) => {
  const idParticipacion = parsePositiveInt(req.params.id, "id");
  const data = await participacionesService.updateParticipacion(
    idParticipacion,
    req.body || {},
  );

  if (!data) {
    throw new AppError(404, "Participacion no encontrada");
  }

  ok(res, data);
});

/**
 * Elimina una participación.
 * Antes de borrar, verifica que el usuario autenticado sea el organizador
 * del torneo al que pertenece la participación.
 * ASPECTO MEJORABLE: Usa una importación dinámica del servicio de torneos.
 */
const deleteParticipacion = asyncHandler(async (req, res) => {
  const idParticipacion = parsePositiveInt(req.params.id, "id");
  // Verificar que el usuario autenticado es el organizador del torneo
  const participacion = await participacionesService.getParticipacionById(idParticipacion);
  if (!participacion) throw new AppError(404, "Participacion no encontrada");

  // Importación dinámica del servicio de torneos
  const torneo = await require("../services/torneos.service").getTorneoById(participacion.id_torneo);
  if (!req.user || torneo.id_organizador !== req.user.id_usuario) {
    throw new AppError(403, "No tienes permiso para eliminar esta participación");
  }

  const result = await participacionesService.deleteParticipacionAndConsequences(idParticipacion);
  if (!result) throw new AppError(404, "Participacion no encontrada");

  ok(res, result);
});

// -------------------------------------------
// Solicitudes de participación en torneo
// -------------------------------------------

/**
 * Lista las solicitudes de un torneo. Filtro opcional por estado.
 */
const listSolicitudesByTorneo = asyncHandler(async (req, res) => {
  const idTorneo = parsePositiveInt(req.params.id, "id");
  const data = await participacionesService.listSolicitudesByTorneo({
    idTorneo,
    estado: req.query.estado,
  });

  ok(res, data, { count: data.length });
});

/**
 * Crea una solicitud de participación para un torneo.
 * Requiere id_equipo y respuesta.
 * El parámetro 'id' de la URL corresponde al idTorneo.
 */
const createSolicitudByTorneo = asyncHandler(async (req, res) => {
  const idTorneo = parsePositiveInt(req.params.id, "id");
  requireFields(req.body, ["id_equipo", "respuesta"]);

  const data = await participacionesService.createSolicitudByTorneo({
    idTorneo,
    idEquipo: req.body.id_equipo,
    respuesta: req.body.respuesta,
  });

  created(res, data);
});

/**
 * Decide (acepta o rechaza) una solicitud de participación en un torneo.
 * El parámetro 'id' de la URL es el idParticipacionEquipo.
 * Requiere el campo booleano 'aceptar'.
 *
 * Tras decidir, notifica a los usuarios del equipo.
 * El fallo en la notificación no debería interrumpir la respuesta.
 */
const decidirSolicitud = asyncHandler(async (req, res) => {
  const idParticipacion = parsePositiveInt(req.params.id, "id");

  if (typeof req.body.aceptar !== "boolean") {
    throw new AppError(400, "aceptar debe ser booleano");
  }

  // Recuperamos la solicitud antes de decidir para tener los datos
  const solicitudPrevia =
    await participacionesService.getParticipacionById(idParticipacion);
  if (!solicitudPrevia) {
    throw new AppError(404, "Participacion no encontrada");
  }

  const data = await participacionesService.decideSolicitud({
    idParticipacionEquipo: idParticipacion,
    aceptar: req.body.aceptar,
  });

  if (!data) {
    throw new AppError(404, "Participacion no encontrada");
  }

  // Enviamos la respuesta al cliente inmediatamente
  ok(res, data);

  // Notificamos a los miembros del equipo (no bloqueante)
  // No hace falta await para no retrasar la respuesta
  participacionesService.notificarDecisionMiembros({
    idEquipo: solicitudPrevia.id_equipo,
    aceptada: req.body.aceptar,
    idParticipacion,
    idTorneo: solicitudPrevia.id_torneo,
  });
});

module.exports = {
  listParticipaciones,
  getParticipacionById,
  createParticipacion,
  updateParticipacion,
  deleteParticipacion,
  listSolicitudesByTorneo,
  createSolicitudByTorneo,
  decidirSolicitud,
};