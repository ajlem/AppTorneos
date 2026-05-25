/**
 * Ruta de inicio (Home)
 * =====================
 * Proporciona la vista general con categorías y torneos destacados.
 */

const express = require("express");
const controller = require("../controllers/home.controller");

const router = express.Router();

router.get("/", controller.getHomeOverview);

module.exports = router;