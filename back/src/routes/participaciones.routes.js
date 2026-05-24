/**
 * Rutas de Participaciones
 * ========================
 * CRUD de participaciones de equipos en torneos y decisión de solicitudes.
 * Solo la eliminación está protegida con JWT.
 */

const express = require("express");
const controller = require("../controllers/participaciones.controller");
const authMiddleware = require("../middleware/auth-jwt");

const router = express.Router();

// Decidir sobre una solicitud de participación (sin auth explícita en ruta)
router.patch("/:id/decision", controller.decidirSolicitud);

// Listar participaciones
router.get("/", controller.listParticipaciones);
// Obtener participación por ID
router.get("/:id", controller.getParticipacionById);
// Crear participación
router.post("/", controller.createParticipacion);
// Actualizar participación
router.put("/:id", controller.updateParticipacion);
// Eliminar participación (protegido)
router.delete("/:id", authMiddleware, controller.deleteParticipacion);

module.exports = router;