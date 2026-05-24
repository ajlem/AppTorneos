/**
 * Router principal de la API versión 1
 * ====================================
 * Monta todas las rutas de los distintos recursos bajo el prefijo /api/v1.
 * También proporciona un endpoint raíz con información de recursos disponibles.
 */

const express = require("express");
const usuariosRoutes = require("./usuarios.routes");
const equiposRoutes = require("./equipos.routes");
const categoriasRoutes = require("./categorias.routes");
const homeRoutes = require("./home.routes");
const tiposTorneoRoutes = require("./tipos_torneo.routes");
const torneosRoutes = require("./torneos.routes");
const partidosRoutes = require("./partidos.routes");
const participacionesRoutes = require("./participaciones.routes");
const estadisticasRoutes = require("./estadisticas.routes");
const invitacionesRoutes = require("./invitaciones.routes");
const notificacionesRoutes = require("./notificaciones.routes");

const router = express.Router();

// Endpoint informativo raíz
router.get("/", (_req, res) => {
  res.json({
    ok: true,
    data: {
      service: "AppTorneos API v1",
      resources: {
        usuarios: "/api/v1/usuarios",
        equipos: "/api/v1/equipos",
        categorias: "/api/v1/categorias",
        home: "/api/v1/home",
        tiposTorneo: "/api/v1/tipos-torneo",
        torneos: "/api/v1/torneos",
        partidos: "/api/v1/partidos",
        participaciones: "/api/v1/participaciones",
        estadisticas: "/api/v1/estadisticas",
        invitaciones: "/api/v1/invitaciones",
        notificaciones: "/api/v1/notificaciones",
      },
    },
  });
});

// Montaje de rutas
router.use("/usuarios", usuariosRoutes);
router.use("/equipos", equiposRoutes);
router.use("/categorias", categoriasRoutes);
router.use("/home", homeRoutes);
router.use("/tipos-torneo", tiposTorneoRoutes);
router.use("/torneos", torneosRoutes);
router.use("/partidos", partidosRoutes);
router.use("/participaciones", participacionesRoutes);
router.use("/estadisticas", estadisticasRoutes);
router.use("/invitaciones", invitacionesRoutes);
router.use("/notificaciones", notificacionesRoutes);

module.exports = router;