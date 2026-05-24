/**
 * Controlador de Estadísticas
 * ===========================
 * Proporciona endpoints para consultar equipos de un usuario,
 * el historial de Elo y el ranking.
 *
 * MEJORABLE (AUTH): No se verifica que el usuario autenticado coincida con el idUsuario de la URL,
 * lo que supone un riesgo de seguridad (cualquier usuario puede ver estadísticas ajenas).
 */

const estadisticasService = require("../services/estadisticas.service");
const { ok, parsePositiveInt, asyncHandler } = require("../utils/http");
const { AppError } = require("../utils/errors");

/**
 * Lista los equipos de un usuario.
 * El id del usuario se toma de la URL, no del token de autenticación.
 */
const listEquiposUsuario = asyncHandler(async (req, res) => {
  const idUsuario = parsePositiveInt(req.params.idUsuario, "idUsuario");
  const data = await estadisticasService.listEquiposUsuario(idUsuario);
  ok(res, data);
});

/**
 * Obtiene el historial de Elo de un usuario, opcionalmente filtrado por equipo.
 * El servicio devuelve un objeto con posibles propiedades `forbidden` para control de acceso.
 */
const getEloHistorial = asyncHandler(async (req, res) => {
  const idUsuario = parsePositiveInt(req.params.idUsuario, "idUsuario");
  const equipoIdRaw = req.query.equipoId;
  const equipoId = equipoIdRaw ? parsePositiveInt(equipoIdRaw, "equipoId") : null;

  const data = await estadisticasService.getEloHistorial({
    idUsuario,
    idEquipo: equipoId,
  });

  if (!data) {
    throw new AppError(404, "No se encontró un equipo para este usuario");
  }

  if (data.forbidden) {
    throw new AppError(403, "El equipo no pertenece a este usuario");
  }

  ok(res, data);
});

/**
 * Obtiene el ranking de un usuario, con filtro opcional por equipo.
 * Similar a getEloHistorial en estructura y validación.
 */
const getRanking = asyncHandler(async (req, res) => {
  const idUsuario = parsePositiveInt(req.params.idUsuario, "idUsuario");
  const equipoIdRaw = req.query.equipoId;
  const equipoId = equipoIdRaw ? parsePositiveInt(equipoIdRaw, "equipoId") : null;

  const data = await estadisticasService.getRanking({
    idUsuario,
    idEquipo: equipoId,
  });

  if (!data) {
    throw new AppError(404, "No se encontró un equipo para este usuario");
  }

  if (data.forbidden) {
    throw new AppError(403, "El equipo no pertenece a este usuario");
  }

  ok(res, data);
});

module.exports = {
  listEquiposUsuario,
  getEloHistorial,
  getRanking,
};