/**
 * Rutas de Equipos
 * ================
 * Endpoints para CRUD de equipos, solicitudes de ingreso, icono e historial Elo.
 * Mezcla rutas públicas y protegidas con JWT.
 *
 */

const express = require("express");
const controller = require("../controllers/equipos.controller");
const authJwt = require("../middleware/auth-jwt");
const { upload } = require("../middleware/upload-equipo-icon");

const router = express.Router();

// Listar todos los equipos (público)
router.get("/", controller.listEquipos);

// Listar solicitudes de ingreso del usuario autenticado
router.get(
  "/solicitudes/usuario/:idUsuario",
  authJwt,
  controller.listSolicitudesIngresoUsuario,
);

// Decidir sobre una solicitud de ingreso (entrenador)
router.patch(
  "/solicitudes/:idSolicitudEquipo/decision",
  authJwt,
  controller.decidirSolicitudIngresoEquipo,
);

// Obtener equipos de un usuario por ID (público)
router.get("/usuario/:idUsuario", controller.getEquiposByUsuario);

// Ver solicitudes de ingreso de un equipo (entrenador)
router.get(
  "/:idEquipo/solicitudes",
  authJwt,
  controller.listSolicitudesIngresoEquipo,
);

// Crear solicitud de ingreso a un equipo (usuario autenticado)
router.post(
  "/:idEquipo/solicitudes",
  authJwt,
  controller.createSolicitudIngresoEquipo,
);

// Historial ELO del equipo (público)
router.get("/:idEquipo/elo-historial", controller.getEloHistorialEquipo);

// Obtener equipo por ID (público)
router.get("/:id", controller.getEquipoById);

// Crear equipo (público, sin icono)
router.post("/", controller.createEquipo);

// Actualizar equipo (público, sin autenticación)
router.put("/:id", controller.updateEquipo);

// Obtener icono del equipo
router.get("/:id/icono", controller.getEquipoIcono);

// Crear equipo con subida de icono (público)
router.post("/", upload.single("icono"), controller.createEquipo);

module.exports = router;