/**
 * Servicio de Invitaciones
 * ========================
 * Gestiona la creación, consulta, aceptación y rechazo de invitaciones.
 * Incluye lógica post-aceptación: añadir árbitro al torneo o jugador al equipo.
 * Captura el error específico de tabla inexistente (42P01).
 */

const { pool } = require("../db/pool");
const { AppError } = require("../utils/errors");

/**
 * Crea una invitación genérica.
 * Si la tabla no existe (código 42P01), devuelve un error específico.
 */
async function crearInvitacion({ tipo, id_torneo, id_equipo, id_usuario_invitado, id_usuario_invitador, datos }) {
  try {
    const result = await pool.query(
      `INSERT INTO invitacion (tipo, id_torneo, id_equipo, id_usuario_invitado, id_usuario_invitador, datos)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [tipo, id_torneo || null, id_equipo || null, id_usuario_invitado, id_usuario_invitador, datos ? JSON.stringify(datos) : null]
    );
    return result.rows[0];
  } catch (err) {
    if (err && err.code === '42P01') {
      throw new AppError(500, 'Tabla "invitacion" no encontrada en la base de datos. Ejecuta las migraciones o importa el esquema.');
    }
    throw err;
  }
}

/**
 * Obtiene las invitaciones pendientes de un usuario.
 */
async function obtenerInvitacionesPendientesPorUsuario(id_usuario_invitado) {
  try {
    const { rows } = await pool.query(
      `SELECT * FROM invitacion WHERE id_usuario_invitado = $1 AND estado = 'pendiente' ORDER BY fecha_envio DESC`,
      [id_usuario_invitado]
    );
    return rows;
  } catch (err) {
    if (err && err.code === '42P01') {
      throw new AppError(500, 'Tabla "invitacion" no encontrada en la base de datos. Ejecuta las migraciones o importa el esquema.');
    }
    throw err;
  }
}

/**
 * Acepta una invitación:
 * 1. Cambia estado a 'aceptada'.
 * 2. Según el tipo, inserta en arbitro_torneo o pertenece.
 * Retorna null si la invitación ya no estaba pendiente.
 */
async function aceptarInvitacion(idInvitacion) {
  try {
    // 1. Marcar como aceptada
    const { rows } = await pool.query(
      `UPDATE invitacion SET estado = 'aceptada', fecha_respuesta = NOW()
       WHERE id_invitacion = $1 AND estado = 'pendiente'
       RETURNING *`,
      [idInvitacion]
    );
    const invitacion = rows[0];
    if (!invitacion) return null;

    // 2. Lógica según tipo
    if (invitacion.tipo === "arbitro_torneo") {
      await pool.query(
        `INSERT INTO arbitro_torneo (id_usuario, id_torneo) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [invitacion.id_usuario_invitado, invitacion.id_torneo]
      );
    } else if (invitacion.tipo === "jugador_equipo") {
      await pool.query(
        `INSERT INTO pertenece (id_usuario, id_equipo, fecha_inicio) VALUES ($1, $2, CURRENT_DATE) ON CONFLICT DO NOTHING`,
        [invitacion.id_usuario_invitado, invitacion.id_equipo]
      );
    }
    return invitacion;
  } catch (err) {
    if (err && err.code === '42P01') {
      throw new AppError(500, 'Tabla "invitacion" no encontrada en la base de datos. Ejecuta las migraciones o importa el esquema.');
    }
    throw err;
  }
}

/**
 * Rechaza una invitación cambiando su estado a 'rechazada'.
 */
async function rechazarInvitacion(idInvitacion) {
  try {
    const { rows } = await pool.query(
      `UPDATE invitacion SET estado = 'rechazada', fecha_respuesta = NOW()
       WHERE id_invitacion = $1 AND estado = 'pendiente'
       RETURNING *`,
      [idInvitacion]
    );
    return rows[0];
  } catch (err) {
    if (err && err.code === '42P01') {
      throw new AppError(500, 'Tabla "invitacion" no encontrada en la base de datos. Ejecuta las migraciones o importa el esquema.');
    }
    throw err;
  }
}

module.exports = {
  crearInvitacion,
  aceptarInvitacion,
  rechazarInvitacion,
  obtenerInvitacionesPendientesPorUsuario,
};