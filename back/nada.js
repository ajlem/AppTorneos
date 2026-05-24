/**
 * Punto de entrada del servidor (nada.js)
 * =======================================
 * Importa la aplicación configurada en app.js, inicia el servidor HTTP
 * en el puerto definido y maneja señales de terminación para cerrar la
 * conexión a la base de datos de forma controlada.
 *
 * TO-DO / MEJORABLE / REVIEW: El nombre "nada.js" no es descriptivo; debería renombrarse a server.js o index.js o similares.
 */

const app = require("./src/app");
const { pool } = require("./src/db/pool");

const port = parseInt(process.env.PORT || "3000", 10);

app.listen(port, () => {
  console.log(`Backend listening on port ${port}`);
});

/**
 * Función de apagado controlado: cierra el pool de conexiones a la BD y sale.
 */
const shutdown = async () => {
  try {
    await pool.end();
  } finally {
    process.exit(0);
  }
};

// Captura de señales de terminación para un apagado limpio
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);