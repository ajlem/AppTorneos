/**
 * Aplicación principal (Express)
 * ==============================
 * Configura middlewares globales, rutas base, health check y migraciones ad-hoc
 * (asegura columnas en la BD al iniciar). Monta las rutas de la API v1.
 */

const express = require("express");
const cors = require("cors");
const { pool } = require("./db/pool");
const v1Routes = require("./routes/v1");
const { notFound } = require("./middleware/not-found");
const { errorHandler } = require("./middleware/error-handler");

const app = express();

/**
 * Migración “al vuelo”: añade columnas si no existen en las tablas.
 * Esto se ejecuta cada vez que arranca la aplicación.
 *  (No es una práctica recomendada para producción)
 */
const ensureSchemaColumns = async () => {
  try {
    await pool.query("ALTER TABLE categoria ADD COLUMN IF NOT EXISTS icono TEXT");
    await pool.query("ALTER TABLE equipo ADD COLUMN IF NOT EXISTS icono TEXT");
    await pool.query("ALTER TABLE torneo ADD COLUMN IF NOT EXISTS encuesta JSONB");
    await pool.query("ALTER TABLE torneo ADD COLUMN IF NOT EXISTS norma_puntuacion TEXT");
    await pool.query("ALTER TABLE torneo ADD COLUMN IF NOT EXISTS preferencia_horario JSONB");
    await pool.query(
      "ALTER TABLE torneo ADD COLUMN IF NOT EXISTS tipo_generacion_enfrentamientos VARCHAR(30)",
    );
    await pool.query(
      "ALTER TABLE torneo ADD COLUMN IF NOT EXISTS id_campeon_participacion BIGINT",
    );
  } catch (error) {
    console.error("No se pudieron asegurar columnas de esquema:", error);
  }
};

ensureSchemaColumns(); // Se ejecuta en el arranque

// Configuración CORS: permite orígenes definidos en CORS_ORIGIN o todos (*)
app.use(
  cors({
    origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(",") : "*",
  }),
);

// Parseo de cuerpos JSON y URL-encoded (límite 1 MB para JSON)
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

/**
 * Ruta raíz informativa.
 */
app.get("/", (_req, res) => {
  res.json({
    ok: true,
    data: {
      service: "AppTorneos backend",
      status: "running",
      health: "/health",
      api: "/api/v1",
    },
  });
});

/**
 * Health check: verifica la conexión a la base de datos.
 */
app.get("/health", async (_req, res, next) => {
  try {
    const result = await pool.query("SELECT 1 AS ok");
    res.json({
      ok: true,
      data: {
        status: "ok",
        db: result.rows[0].ok === 1 ? "connected" : "unknown",
      },
    });
  } catch (error) {
    next(error);
  }
});

// Montaje de las rutas de la API v1
app.use("/api/v1", v1Routes);

// Middleware 404 (debe ir después de las rutas)
app.use(notFound);

// Manejador de errores global
app.use(errorHandler);

module.exports = app;