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
 * Tras decidir, notifica al usuario que solicitó la participación del resultado.
 * El fallo en la notificación no interrumpe la respuesta.
 */
const decidirSolicitud = asyncHandler(async (req, res) => {
  const idParticipacion = parsePositiveInt(req.params.id, "id");

  if (typeof req.body.aceptar !== "boolean") {
    throw new AppError(400, "aceptar debe ser booleano");
  }

  // Recuperamos la solicitud antes de decidir para tener los datos del solicitante
  const solicitudPrevia = await participacionesService.getParticipacionById(idParticipacion);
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

  // Respuesta principal ya lista — enviamos antes de intentar la notificación
  ok(res, data);

  // Notificación secundaria: al usuario/equipo que pidió participar
  try {
    const aceptada = req.body.aceptar;

    // id_usuario_solicitante puede estar en distintos campos según el modelo;
    // ajusta el nombre de campo según tu schema real.
    const idUsuarioDestino =
      solicitudPrevia.id_usuario_solicitante ??
      solicitudPrevia.id_usuario ??
      solicitudPrevia.id_capitan;

    if (idUsuarioDestino) {
      await notificacionesService.crearNotificacion({
        id_usuario_destino: idUsuarioDestino,
        tipo: "decision_solicitud_participacion_torneo",
        titulo: aceptada
          ? "Participación en torneo aceptada"
          : "Participación en torneo rechazada",
        mensaje: aceptada
          ? "Tu solicitud de participación en el torneo ha sido aceptada."
          : "Tu solicitud de participación en el torneo ha sido rechazada.",
        datos: {
          id_participacion: idParticipacion,
          id_torneo: solicitudPrevia.id_torneo,
          id_equipo: solicitudPrevia.id_equipo,
          aceptada,
        },
      });
    }
  } catch (notifError) {
    console.error("[notificaciones] Error al notificar decisión de participación en torneo:", notifError);
  }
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