/**
 * Controlador de Torneos
 * ======================
 * Maneja las peticiones HTTP relacionadas con torneos: CRUD, formulario de encuesta,
 * generación de enfrentamientos, brackets de eliminación, clasificación y partidos.
 *
 * Las operaciones de base de datos están delegadas en torneos.service.js,
 * manteniendo una buena separación de responsabilidades.
 */

const torneosService = require("../services/torneos.service");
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
// Consultas de torneos
// -------------------------------------------

/**
 * Lista torneos con paginación y filtros opcionales.
 * Filtros permitidos: estado, organizadorId, categoriaId, tipoTorneoId.
 */
const listTorneos = asyncHandler(async (req, res) => {
  const { limit, offset } = parsePagination(req.query);
  const data = await torneosService.listTorneos({
    limit,
    offset,
    estado: req.query.estado,
    organizadorId: req.query.organizadorId,
    categoriaId: req.query.categoriaId,
    tipoTorneoId: req.query.tipoTorneoId,
  });

  ok(res, data, { limit, offset, count: data.length });
});

/**
 * Obtiene un torneo por su ID.
 */
const getTorneoById = asyncHandler(async (req, res) => {
  const idTorneo = parsePositiveInt(req.params.id, "id");
  const data = await torneosService.getTorneoById(idTorneo);

  if (!data) {
    throw new AppError(404, "Torneo no encontrado");
  }

  ok(res, data);
});

/**
 * Crea un nuevo torneo. Los campos obligatorios son: nombre, id_categoria, id_tipo_torneo.
 * NOTA: No se asigna automáticamente el organizador desde el usuario autenticado.
 */
const createTorneo = asyncHandler(async (req, res) => {
  requireFields(req.body, ["nombre", "id_categoria", "id_tipo_torneo"]);
  const data = await torneosService.createTorneo(req.body);
  created(res, data);
});

/**
 * Actualiza un torneo existente.
 * Se realiza una verificación de autorización: si hay usuario autenticado (req.user),
 * solo el organizador del torneo puede modificarlo.
 *
 */
const updateTorneo = asyncHandler(async (req, res) => {
  const idTorneo = parsePositiveInt(req.params.id, "id");

  // Verificar que el usuario autenticado sea el organizador del torneo
  if (req.user) {
    const torneo = await torneosService.getTorneoById(idTorneo);
    if (!torneo) {
      throw new AppError(404, "Torneo no encontrado");
    }
    if (torneo.id_organizador !== req.user.id_usuario) {
      throw new AppError(
        403,
        "Solo el organizador del torneo puede modificarlo",
      );
    }
  }

  const data = await torneosService.updateTorneo(idTorneo, req.body || {});

  if (!data) {
    throw new AppError(404, "Torneo no encontrado");
  }

  ok(res, data);
});

/* // Opción con autenticación JWT más estricta (comentada, posible mejora)
const updateTorneo = asyncHandler(async (req, res) => {
  const idTorneo = parsePositiveInt(req.params.id, "id");
  // Obtener torneo actual para verificar organizador
  const torneo = await torneosService.getTorneoById(idTorneo);
  if (!torneo) {
    throw new AppError(404, "Torneo no encontrado");
  }
  // Verificar que el usuario autenticado es el organizador
  if (!req.user || torneo.id_organizador !== req.user.id_usuario) {
    throw new AppError(403, "No tienes permiso para modificar este torneo");
  }
  const data = await torneosService.updateTorneo(idTorneo, req.body || {});
  ok(res, data);
});
*/

/**
 * Elimina un torneo por su ID.
 */
const deleteTorneo = asyncHandler(async (req, res) => {
  const idTorneo = parsePositiveInt(req.params.id, "id");
  const deleted = await torneosService.deleteTorneo(idTorneo);

  if (!deleted) {
    throw new AppError(404, "Torneo no encontrado");
  }

  ok(res, { deleted: true });
});

// -------------------------------------------
// Formulario de encuesta del torneo
// -------------------------------------------

/**
 * Obtiene el formulario/encuesta asociado a un torneo.
 */
const getFormularioTorneo = asyncHandler(async (req, res) => {
  const idTorneo = parsePositiveInt(req.params.id, "id");
  const data = await torneosService.getFormularioByTorneoId(idTorneo);

  if (!data) {
    throw new AppError(404, "Torneo no encontrado");
  }

  ok(res, {
    id_torneo: data.id_torneo,
    torneo_nombre: data.nombre,
    formulario: data.encuesta,
  });
});

/**
 * Actualiza el formulario/encuesta de un torneo.
 * Requiere el campo "formulario" en el cuerpo.
 */
const updateFormularioTorneo = asyncHandler(async (req, res) => {
  const idTorneo = parsePositiveInt(req.params.id, "id");

  if (req.body.formulario === undefined) {
    throw new AppError(400, "El campo formulario es requerido");
  }

  const data = await torneosService.updateFormularioByTorneoId(
    idTorneo,
    req.body.formulario,
  );

  if (!data) {
    throw new AppError(404, "Torneo no encontrado");
  }

  ok(res, {
    id_torneo: data.id_torneo,
    torneo_nombre: data.nombre,
    formulario: data.encuesta,
  });
});

// -------------------------------------------
// Generación de competiciones
// -------------------------------------------

/**
 * Genera los enfrentamientos para un torneo (fase de grupos o liga).
 * Parámetro: idTorneo en la URL.
 */
const generarEnfrentamientos = asyncHandler(async (req, res) => {
  const idTorneo = parsePositiveInt(req.params.idTorneo, "idTorneo");
  const data = await torneosService.generarEnfrentamientos(idTorneo);
  created(res, data);
});

/**
 * Genera el bracket de eliminación directa para un torneo.
 */
const generarBracketEliminacion = asyncHandler(async (req, res) => {
  const idTorneo = parsePositiveInt(req.params.idTorneo, "idTorneo");
  const data = await torneosService.generarEliminacion(idTorneo);
  created(res, data);
});

/**
 * Avanza una ronda en el bracket de eliminación directa.
 */
const avanzarRondaEliminacion = asyncHandler(async (req, res) => {
  const idTorneo = parsePositiveInt(req.params.idTorneo, "idTorneo");
  const data = await torneosService.avanzarRondaEliminacion(idTorneo);
  created(res, data);
});

// -------------------------------------------
// Consultas de resultados
// -------------------------------------------

/**
 * Obtiene la clasificación/posiciones de un torneo.
 */
const getClasificacionTorneo = asyncHandler(async (req, res) => {
  const idTorneo = parsePositiveInt(req.params.id, "id");
  const data = await torneosService.getClasificacionTorneo(idTorneo);

  if (!data) {
    throw new AppError(404, "Torneo no encontrado");
  }

  ok(res, data);
});

/**
 * Obtiene los partidos de un torneo (sin paginación actual).
 */
const getPartidosTorneo = asyncHandler(async (req, res) => {
  const idTorneo = parsePositiveInt(req.params.id, "id");
  const data = await torneosService.getPartidosTorneo(idTorneo);

  if (!data) {
    throw new AppError(404, "Torneo no encontrado");
  }

  ok(res, data);
});

/**
 * Obtiene las participaciones (equipos/jugadores) de un torneo.
 * La validación de existencia se basa en que el servicio devuelva un array;
 * si no es array, se asume torneo no encontrado.
 */
const getParticipacionesTorneo = asyncHandler(async (req, res) => {
  const idTorneo = parsePositiveInt(req.params.id, "id");
  const data = await torneosService.getParticipacionesTorneo(idTorneo);

  if (!Array.isArray(data)) {
    throw new AppError(404, "Torneo no encontrado");
  }

  ok(res, data);
});

const getArbitrosTorneo = asyncHandler(async (req, res) => {
  const idTorneo = parsePositiveInt(req.params.id, "id");
  // Verificar que el torneo existe
  const torneo = await torneosService.getTorneoById(idTorneo);
  if (!torneo) {
    throw new AppError(404, "Torneo no encontrado");
  }
  const data = await torneosService.getArbitrosByTorneoId(idTorneo);
  ok(res, data);
});

module.exports = {
  listTorneos,
  getTorneoById,
  getClasificacionTorneo,
  getPartidosTorneo,
  getParticipacionesTorneo,
  createTorneo,
  updateTorneo,
  deleteTorneo,
  getFormularioTorneo,
  updateFormularioTorneo,
  generarEnfrentamientos,
  generarBracketEliminacion,
  avanzarRondaEliminacion,
  getArbitrosTorneo,
};