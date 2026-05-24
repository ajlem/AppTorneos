/**
 * Rutas de Categorías
 * ===================
 * Define los endpoints para la gestión de categorías de torneo.
 * Incluye subida de icono mediante multer.
 */

const express = require("express");
const categoriasController = require("../controllers/categorias.controller");
const { upload } = require("../middleware/upload-categoria-icon");

const router = express.Router();

// Listar categorías con paginación
router.get("/", categoriasController.listCategorias);
// Obtener el icono de una categoría específica
router.get("/:id/icono", categoriasController.getCategoriaIcono);
// Crear categoría con posible icono (archivo en campo "icono")
router.post("/", upload.single("icono"), categoriasController.createCategoria);
// Listar tipos de torneo asociados a una categoría
router.get("/:id/tipos-torneo", categoriasController.listTiposByCategoria);

module.exports = router;