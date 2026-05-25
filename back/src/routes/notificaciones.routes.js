/**
 * Rutas de Notificaciones
 * =======================
 * CRUD de notificaciones: creación, consulta por usuario, consulta general,
 * marcado como leída y eliminación.
 *
 * MEJORABLE (AUTH): Ninguna ruta está protegida con autenticación.
 */

const express = require("express");
const router = express.Router();
const notificacionesController = require("../controllers/notificaciones.controller");

// Crear notificación
router.post("/", notificacionesController.crearNotificacion);

// Consultar notificaciones de un usuario
router.get("/usuario/:idUsuario", notificacionesController.getNotificacionesUsuario);

// Consultar notificaciones con filtros (genérico, sin límites)
router.get("/", notificacionesController.getNotificaciones);

// Marcar como leída
router.patch("/:idNotificacion/leida", notificacionesController.marcarComoLeida);

// Eliminar notificación
router.delete("/:idNotificacion", notificacionesController.eliminarNotificacion);

module.exports = router;