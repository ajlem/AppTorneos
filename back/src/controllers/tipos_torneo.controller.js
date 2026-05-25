/**
 * Controlador de Tipos de Torneo
 * ==============================
 * Únicamente expone un endpoint para listar los tipos de torneo disponibles,
 * normalmente usados en formularios de creación de torneos.
 */

const tiposTorneoService = require("../services/tipos_torneo.service");
const { ok, parsePagination, asyncHandler } = require("../utils/http");

/**
 * Lista los tipos de torneo con paginación.
 */
const listTiposTorneo = asyncHandler(async (req, res) => {
  const { limit, offset } = parsePagination(req.query);
  const data = await tiposTorneoService.listTiposTorneo({ limit, offset });
  ok(res, data, { limit, offset, count: data.length });
});

module.exports = {
  listTiposTorneo,
};