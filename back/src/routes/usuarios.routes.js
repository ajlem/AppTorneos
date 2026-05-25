/**
 * Rutas de Usuarios
 * =================
 * Incluye registro, login, perfil, imagen de perfil, calendario y CRUD.
 * Algunas rutas están protegidas con JWT, otras son públicas.
 */

const express = require("express");
const controller = require("../controllers/usuarios.controller");
const authJwt = require("../middleware/auth-jwt");

const router = express.Router();

// Ruta de prueba protegida con JWT (dev only)
router.get("/pruebajwteliminarluego", authJwt, controller.pruebajwteliminarluego);

// Cambio de contraseña (autenticado con JWT)
router.post("/modifyPsswd", authJwt, controller.modifyPsswd);

// Registro y login (públicos)
router.post("/register", controller.registerUsuario);
router.post("/login", controller.loginUsuario);

// Calendario de partidos del usuario (por equipos actuales)
router.get("/:idUsuario/calendario", controller.getCalendarioUsuario);

// Actualizar perfil del usuario autenticado
router.put("/me", authJwt, controller.updateMe);

// Imagen de perfil de usuario por id (público)
router.get("/:idUsuario/profile-pic", controller.getUsuarioProfilePic);

// Subir foto de perfil del usuario autenticado
const upload = require("../middleware/upload-profile-pic");
router.post("/me/profile-pic", authJwt, upload.single("foto"), controller.uploadProfilePic);

// CRUD básico (público en su mayoría)
router.get("/", controller.listUsuarios);
router.get("/:id", controller.getUsuarioById);
router.post("/", controller.createUsuario);
router.put("/:id", controller.updateUsuario);
router.delete("/:id", controller.deleteUsuario);

// Eliminar foto de perfil del usuario autenticado
router.delete("/me/profile-pic", authJwt, controller.deleteProfilePic);

module.exports = router;