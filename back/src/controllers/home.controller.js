/**
 * Controlador de la página de inicio (Home)
 * =========================================
 * Proporciona una vista general con categorías y torneos destacados.
 */

const homeService = require("../services/home.service");
const { ok, parsePositiveInt, asyncHandler } = require("../utils/http");

/**
 * Obtiene un resumen para la página principal.
 * Parámetros opcionales:
 *   - categoriasLimit: número máximo de categorías (defecto 6).
 *   - torneosLimit: número máximo de torneos (defecto 5).
 */
const getHomeOverview = asyncHandler(async (req, res) => {
  const categoriasLimit = req.query.categoriasLimit
    ? parsePositiveInt(req.query.categoriasLimit, "categoriasLimit")
    : 6;
  const torneosLimit = req.query.torneosLimit
    ? parsePositiveInt(req.query.torneosLimit, "torneosLimit")
    : 5;

  const data = await homeService.getHomeOverview({ categoriasLimit, torneosLimit });
  ok(res, data, { categoriasLimit, torneosLimit });
});

module.exports = {
  getHomeOverview,
};