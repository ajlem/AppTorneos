/**
 * Controlador de Categorías
 * =========================
 * Maneja las peticiones HTTP relacionadas con categorías de torneos:
 * listado, creación, icono asociado y tipos de torneo por categoría.
 * 
 * Incluye lógica de manipulación de archivos (iconos) y construcción de URLs.
 */

const categoriasService = require("../services/categorias.service");
const fs = require("fs");
const path = require("path");
const {
  ok,
  created,
  parsePositiveInt,
  parsePagination,
  requireFields,
  asyncHandler,
} = require("../utils/http");

// Importa configuración del middleware de subida de iconos
const {
  CATEGORY_ICONS_DIR,
  DEFAULT_CATEGORY_ICON,
} = require("../middleware/upload-categoria-icon");

/**
 * Añade al objeto de categoría la URL pública de su icono.
 * Si la categoría es nula, la devuelve tal cual.
 * @param {Object|null} categoria - Objeto categoría con id_categoria.
 * @returns {Object|null} Categoría enriquecida con campo icono_url.
 */
const withIconUrl = (categoria) => {
  if (!categoria) {
    return categoria;
  }

  return {
    ...categoria,
    icono_url: `/api/v1/categorias/${categoria.id_categoria}/icono`,
  };
};

/**
 * Lista todas las categorías con paginación.
 * Enriquece cada categoría con su URL de icono.
 */
const listCategorias = asyncHandler(async (req, res) => {
  const { limit, offset } = parsePagination(req.query);
  const data = await categoriasService.listCategorias({ limit, offset });
  const enriched = data.map(withIconUrl);
  ok(res, enriched, { limit, offset, count: enriched.length });
});

/**
 * Crea una nueva categoría.
 * Requiere "nombre" y "participantes_por_partida".
 * Si se sube un archivo (icono), lo asocia al campo icono.
 * Si la creación falla, elimina el archivo subido para no dejar basura.
 * 
 * (MEJORABLE: Usa fs síncrono en el bloque catch, y logs de depuración activos)
 */
const createCategoria = asyncHandler(async (req, res) => {
  console.log("Body:", req.body); // Log the body to verify received data
  console.log("File:", req.file); // Log the file to verify received file

  requireFields(req.body, ["nombre", "participantes_por_partida"]);
  req.body.icono = req.file ? req.file.filename : null;
  let data;
  try {
    data = await categoriasService.createCategoria(req.body);
  } catch (error) {
    if (req.file) {
      const imgPath = path.join(CATEGORY_ICONS_DIR, req.file.filename);
      if (fs.existsSync(imgPath)) {
        fs.unlinkSync(imgPath);
      }
    }
    throw error;
  }

  created(res, withIconUrl(data));
});

/**
 * Sirve el archivo de icono de una categoría.
 * Si la categoría no tiene icono o el archivo no existe, usa el icono por defecto.
 * Si ni siquiera existe el icono por defecto, devuelve 404.
 */
const getCategoriaIcono = asyncHandler(async (req, res) => {
  const idCategoria = parsePositiveInt(req.params.id, "id");
  const icono = await categoriasService.getCategoriaIcono(idCategoria);
  const iconoFilename = icono || DEFAULT_CATEGORY_ICON;

  const imgPath = path.join(CATEGORY_ICONS_DIR, iconoFilename);
  if (!fs.existsSync(imgPath)) {
    return res.status(404).json({ ok: false, error: { message: "Icono no encontrado" } });
  }

  return res.sendFile(imgPath);
});

/**
 * Lista los tipos de torneo asociados a una categoría.
 */
const listTiposByCategoria = asyncHandler(async (req, res) => {
  const idCategoria = parsePositiveInt(req.params.id, "id");
  const data = await categoriasService.listTiposTorneoByCategoriaId(idCategoria);
  ok(res, data);
});

module.exports = {
  listCategorias,
  createCategoria,
  getCategoriaIcono,
  listTiposByCategoria,
};