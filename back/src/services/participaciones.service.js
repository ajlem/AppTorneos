/**
 * Servicio de Participaciones
 * ===========================
 * Gestiona las operaciones de base de datos y lógica de negocio para las
 * participaciones de equipos en torneos.
 *
 * Incluye:
 *  - CRUD de participaciones
 *  - Verificación de conflictos de usuarios entre equipos del mismo torneo
 *  - Eliminación de participaciones con consecuencias sobre los partidos
 *  - Solicitudes de ingreso a torneo y su decisión (aceptar/rechazar)
 *  - Envío de notificaciones al organizador del torneo
 *
 * Depende de notificaciones.service.js y partidos.service.js.
 */

const { pool } = require("../db/pool");
const notificacionesService = require('./notificaciones.service');
const partidosService = require('./partidos.service');

// ---------------------------------------------------------------------------
// CRUD básico de participaciones
// ---------------------------------------------------------------------------

/**
 * Lista participaciones con paginación.
 * Filtros opcionales: torneoId, equipoId, estado.
 */
const listParticipaciones = async ({
  limit,
  offset,
  torneoId,
  equipoId,
  estado,
}) => {
  const values = [limit, offset];
  const filters = [];

  if (torneoId) {
    values.push(torneoId);
    filters.push(`p.id_torneo = $${values.length}`);
  }

  if (equipoId) {
    values.push(equipoId);
    filters.push(`p.id_equipo = $${values.length}`);
  }

  if (estado) {
    values.push(estado);
    filters.push(`p.estado = $${values.length}`);
  }

  const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";

  const result = await pool.query(
    `SELECT
      p.id_participacion_equipo,
      p.id_torneo,
      t.nombre AS torneo_nombre,
      p.id_equipo,
      e.nombre AS equipo_nombre,
      p.fecha,
      p.respuesta,
      p.estado,
      p.puntuacion
     FROM participacion_torneo_equipo p
     JOIN torneo t ON t.id_torneo = p.id_torneo
     JOIN equipo e ON e.id_equipo = p.id_equipo
     ${where}
     ORDER BY p.id_participacion_equipo DESC
     LIMIT $1 OFFSET $2`,
    values,
  );

  return result.rows;
};

/**
 * Obtiene una participación por su ID.
 */
const getParticipacionById = async (idParticipacionEquipo) => {
  const result = await pool.query(
    `SELECT
      p.id_participacion_equipo,
      p.id_torneo,
      t.nombre AS torneo_nombre,
      p.id_equipo,
      e.nombre AS equipo_nombre,
      p.fecha,
      p.respuesta,
      p.estado,
      p.puntuacion
     FROM participacion_torneo_equipo p
     JOIN torneo t ON t.id_torneo = p.id_torneo
     JOIN equipo e ON e.id_equipo = p.id_equipo
     WHERE p.id_participacion_equipo = $1`,
    [idParticipacionEquipo],
  );

  return result.rows[0] || null;
};

/**
 * Crea una participación simple (sin notificación ni validación de conflictos).
 */
const createParticipacion = async ({
  id_torneo,
  id_equipo,
  respuesta,
  estado,
  puntuacion,
}) => {
  const result = await pool.query(
    `INSERT INTO participacion_torneo_equipo (id_torneo, id_equipo, respuesta, estado, puntuacion)
     VALUES ($1, $2, $3::jsonb, $4, $5)
     RETURNING id_participacion_equipo`,
    [
      id_torneo,
      id_equipo,
      respuesta ? JSON.stringify(respuesta) : null,
      estado || "pendiente",
      puntuacion ?? 0,
    ],
  );

  return getParticipacionById(result.rows[0].id_participacion_equipo);
};

/**
 * Actualiza una participación dinámicamente según los campos enviados en el payload.
 * Si no se envían campos, retorna la participación actual.
 */
const updateParticipacion = async (idParticipacionEquipo, payload) => {
  const mapping = {
    id_torneo: "id_torneo",
    id_equipo: "id_equipo",
    estado: "estado",
    puntuacion: "puntuacion",
  };

  const fields = [];
  const values = [];

  Object.keys(mapping).forEach((key) => {
    if (payload[key] !== undefined) {
      values.push(payload[key]);
      fields.push(`${mapping[key]} = $${values.length}`);
    }
  });

  if (payload.respuesta !== undefined) {
    values.push(payload.respuesta ? JSON.stringify(payload.respuesta) : null);
    fields.push(`respuesta = $${values.length}::jsonb`);
  }

  if (!fields.length) {
    return getParticipacionById(idParticipacionEquipo);
  }

  values.push(idParticipacionEquipo);

  const result = await pool.query(
    `UPDATE participacion_torneo_equipo
     SET ${fields.join(", ")}
     WHERE id_participacion_equipo = $${values.length}
     RETURNING id_participacion_equipo`,
    values,
  );

  if (!result.rowCount) {
    return null;
  }

  return getParticipacionById(idParticipacionEquipo);
};

/**
 * Elimina una participación (borrado físico simple, sin consecuencias en partidos).
 */
const deleteParticipacion = async (idParticipacionEquipo) => {
  const result = await pool.query(
    `DELETE FROM participacion_torneo_equipo
     WHERE id_participacion_equipo = $1
     RETURNING id_participacion_equipo`,
    [idParticipacionEquipo],
  );

  return Boolean(result.rowCount);
};

// ---------------------------------------------------------------------------
// Utilidades para normas y conflictos
// ---------------------------------------------------------------------------

/**
 * Parsea una cadena de configuración de norma de puntuación en formato
 * "clave=valor;clave:valor,..." y devuelve un objeto con las claves y valores.
 *
 * Se usa tanto para normas de liga como para parámetros de eliminación.
 */
const parseNormaConfig = (norma) => {
  if (!norma || typeof norma !== "string") return {};
  const config = {};
  const parts = norma
    .split(/[;,]/)
    .map((p) => p.trim())
    .filter(Boolean);
  for (const part of parts) {
    const sep = part.includes("=") ? "=" : part.includes(":") ? ":" : null;
    if (!sep) continue;
    const [k, v] = part.split(sep).map((x) => x.trim());
    if (!k || !v) continue;
    const maybeNumber = Number(v);
    config[k] = Number.isNaN(maybeNumber) ? v : maybeNumber;
  }
  return config;
};

/**
 * Verifica si algún usuario del equipo ya participa en el torneo con otro equipo.
 *
 * @param {number} idTorneo
 * @param {number} idEquipo
 * @param {object|null} queryClient - Cliente de BD opcional (para transacciones)
 * @returns {Object} { hayConflicto: boolean, conflictos: Array }
 */
const verificarConflictosUsuariosEnTorneo = async (idTorneo, idEquipo, queryClient = null) => {
  const client = queryClient || pool;

  // 1. Obtener todos los usuarios del equipo que quiere entrar
  const usuariosEquipoRes = await client.query(
    `SELECT DISTINCT p.id_usuario
     FROM pertenece p
     WHERE p.id_equipo = $1 AND (p.fecha_fin IS NULL OR p.fecha_fin >= CURRENT_DATE)`,
    [idEquipo]
  );

  const usuariosEquipo = usuariosEquipoRes.rows.map((r) => Number(r.id_usuario));

  if (usuariosEquipo.length === 0) {
    return { hayConflicto: false, conflictos: [] };
  }

  // 2. Verificar si alguno de esos usuarios ya participa en el torneo (en equipos diferentes)
  const conflictosRes = await client.query(
    `SELECT DISTINCT
       u.id_usuario,
       u.nombre_usuario,
       e.id_equipo,
       e.nombre AS nombre_equipo,
       pte.estado
     FROM usuario u
     JOIN pertenece p ON p.id_usuario = u.id_usuario
       AND (p.fecha_fin IS NULL OR p.fecha_fin >= CURRENT_DATE)
     JOIN equipo e ON e.id_equipo = p.id_equipo
     JOIN participacion_torneo_equipo pte ON pte.id_equipo = e.id_equipo
       AND pte.id_torneo = $1
       AND pte.estado IN ('jugando', 'pendiente')
     WHERE u.id_usuario = ANY($2::int[])
       AND e.id_equipo != $3
     ORDER BY u.id_usuario, e.id_equipo`,
    [idTorneo, usuariosEquipo, idEquipo]
  );

  const conflictos = [];
  const usuariosConflicto = new Map();

  for (const row of conflictosRes.rows) {
    const idUsuario = Number(row.id_usuario);
    if (!usuariosConflicto.has(idUsuario)) {
      usuariosConflicto.set(idUsuario, {
        id_usuario: idUsuario,
        nombre_usuario: row.nombre_usuario,
        equipos_en_torneo: [],
      });
    }
    usuariosConflicto.get(idUsuario).equipos_en_torneo.push({
      id_equipo: Number(row.id_equipo),
      nombre_equipo: row.nombre_equipo,
      estado: row.estado,
    });
  }

  if (usuariosConflicto.size > 0) {
    conflictos.push(...usuariosConflicto.values());
  }

  return {
    hayConflicto: conflictos.length > 0,
    conflictos,
  };
};

// ---------------------------------------------------------------------------
// Eliminación de participación con consecuencias en partidos
// ---------------------------------------------------------------------------

/**
 * Elimina una participación y gestiona las consecuencias en los partidos del torneo:
 *
 * - Borra las filas de participacion_partido correspondientes.
 * - Si un partido queda con 0 participantes: se cancela.
 * - En Eliminación directa: si queda 1 participante, se marca como ganador y avanza de ronda.
 * - En Eliminación por serie: solo se cancela si quedan menos equipos de los que clasifican;
 *   en ese caso, avanzan todos los restantes.
 * - Recalcula la clasificación en torneos de tipo Liga.
 * - Recalcula las predicciones de los partidos que sigan activos.
 *
 * @returns {Object|null} Resultado con los partidos eliminados, avanzados y predicciones.
 */
const deleteParticipacionAndConsequences = async (idParticipacionEquipo) => {
  const client = await pool.connect();
  const partidosEliminados = [];
  const partidosAvanzados = [];
  const partidosActivos = []; // Rastrear partidos que siguen activos

  try {
    await client.query("BEGIN");

    // Obtener participacion
    const pRes = await client.query(
      `SELECT id_participacion_equipo, id_torneo, id_equipo
       FROM participacion_torneo_equipo
       WHERE id_participacion_equipo = $1 FOR UPDATE`,
      [idParticipacionEquipo],
    );

    if (!pRes.rowCount) {
      await client.query("ROLLBACK");
      return null;
    }

    const { id_torneo: idTorneo } = pRes.rows[0];

    // Obtener tipo de torneo y parámetros
    const torneoRes = await client.query(
      `SELECT tt.nombre AS tipo_torneo, t.norma_puntuacion, c.participantes_por_partida
       FROM torneo t
       JOIN tipo_torneo tt ON tt.id_tipo_torneo = t.id_tipo_torneo
       JOIN categoria c ON c.id_categoria = t.id_categoria
       WHERE t.id_torneo = $1`,
      [idTorneo],
    );
    const tipoTorneo = torneoRes.rows[0]?.tipo_torneo || null;
    const normaPuntuacion = torneoRes.rows[0]?.norma_puntuacion || null;
    const participantesPorPartido = Number(torneoRes.rows[0]?.participantes_por_partida || 2);
    
    // Parsear norma para obtener clasifican_por_serie
    const normaConfig = parseNormaConfig(normaPuntuacion);
    const clasificanPorSerie = Number(
      normaConfig.clasifican_por_serie || normaConfig.clasificados_por_serie || Math.ceil(participantesPorPartido / 2)
    );

    /**
     * Función auxiliar para cancelar un partido dentro de la transacción.
     */
    const cancelarPartido = async (idPartido, ganadorIdParticipacionEquipo = null) => {
      await client.query(
        `UPDATE partido
         SET estado = 'cancelado', ganador_id_participacion_equipo = $2
         WHERE id_partido = $1`,
        [idPartido, ganadorIdParticipacionEquipo],
      );
    };

    // Buscar partidos que contengan esta participacion
    const partidosQ = await client.query(
      `SELECT p.id_partido, p.id_partido_siguiente
       FROM partido p
       JOIN participacion_partido pp ON pp.id_partido = p.id_partido
       WHERE pp.id_participacion_equipo = $1`,
      [idParticipacionEquipo],
    );

    for (const row of partidosQ.rows) {
      const idPartido = Number(row.id_partido);
      const idPartidoSiguiente = row.id_partido_siguiente;

      // Borrar la participacion en el partido
      await client.query(
        `DELETE FROM participacion_partido WHERE id_partido = $1 AND id_participacion_equipo = $2`,
        [idPartido, idParticipacionEquipo],
      );

      // Verificar cuantas participaciones quedan
      const remRes = await client.query(
        `SELECT id_participacion_equipo FROM participacion_partido WHERE id_partido = $1`,
        [idPartido],
      );

      if (!remRes.rowCount) {
        // Ningun participante -> cancelar partido
        await cancelarPartido(idPartido);
        partidosEliminados.push(idPartido);
        continue;
      }

      // Caso: Eliminación por serie
      if (tipoTorneo === "Eliminación por serie") {
        const equiposRestantes = remRes.rowCount;
        // Solo cancelar si quedan menos equipos que los que pueden pasar a siguiente ronda
        if (equiposRestantes < clasificanPorSerie) {
          // Cancelar el partido y avanzar automáticamente todos los equipos restantes
          await cancelarPartido(idPartido);
          partidosEliminados.push(idPartido);
          
          // Avanzar todos los equipos restantes al siguiente partido
          if (idPartidoSiguiente) {
            for (const participante of remRes.rows) {
              const idParticipacionEquipoRestante = Number(participante.id_participacion_equipo);
              const exists = await client.query(
                `SELECT 1 FROM participacion_partido WHERE id_partido = $1 AND id_participacion_equipo = $2`,
                [idPartidoSiguiente, idParticipacionEquipoRestante],
              );
              if (!exists.rowCount) {
                await client.query(
                  `INSERT INTO participacion_partido (id_partido, id_participacion_equipo) VALUES ($1, $2)`,
                  [idPartidoSiguiente, idParticipacionEquipoRestante],
                );
                partidosAvanzados.push({ from: idPartido, to: idPartidoSiguiente, ganador: idParticipacionEquipoRestante });
              }
            }
          } else {
            // No hay siguiente = es el último partido (final), marcar ganador si queda 1
            if (equiposRestantes === 1) {
              await client.query(
                `UPDATE torneo SET estado = 'acabado' WHERE id_torneo = $1`,
                [idTorneo],
              );
            }
          }
        } else {
          // El partido sigue activo, rastrearlo para recalcular predicción
          partidosActivos.push(idPartido);
        }
        continue;
      }

      // Caso: Eliminación directa - si queda 1 participante
      if (tipoTorneo === "Eliminación directa" && remRes.rowCount === 1) {
        const ganador = Number(remRes.rows[0].id_participacion_equipo);
        await cancelarPartido(idPartido, ganador);

        // Intentar avanzar al partido siguiente si existe
        if (idPartidoSiguiente) {
          const exists = await client.query(
            `SELECT 1 FROM participacion_partido WHERE id_partido = $1 AND id_participacion_equipo = $2`,
            [idPartidoSiguiente, ganador],
          );
          if (!exists.rowCount) {
            await client.query(
              `INSERT INTO participacion_partido (id_partido, id_participacion_equipo) VALUES ($1, $2)`,
              [idPartidoSiguiente, ganador],
            );
            partidosAvanzados.push({ from: idPartido, to: idPartidoSiguiente, ganador });
          }
        } else {
          // No hay siguiente = es el último partido (final)
          await client.query(
            `UPDATE torneo SET estado = 'acabado' WHERE id_torneo = $1`,
            [idTorneo],
          );
        }
        continue;
      }

      // Liga y otros formatos: el partido se cancela
      await cancelarPartido(idPartido);
    }

    // Finalmente borrar la participacion del torneo
    await client.query(
      `DELETE FROM participacion_torneo_equipo WHERE id_participacion_equipo = $1`,
      [idParticipacionEquipo],
    );

    if ((tipoTorneo || "") === "Liga") {
      const norma = partidosService.parseNormaPuntuacionLiga(normaPuntuacion);
      if (norma) {
        await partidosService.recomputeClasificacionLiga(client, { idTorneo, norma });
      }
    }

    await client.query("COMMIT");

    // Recalcular predicciones para partidos que siguen activos (después de COMMIT)
    const prediccionesActualizadas = [];
    for (const idPartido of partidosActivos) {
      try {
        const prediccion = await partidosService.getPrediccionPartido(idPartido);
        if (prediccion) {
          prediccionesActualizadas.push({
            id_partido: idPartido,
            prediccion,
          });
        }
      } catch (e) {
        // Si falla el cálculo de predicción, continuar sin ese partido
        console.error(`Error recalculando predicción para partido ${idPartido}:`, e.message);
      }
    }

    return { 
      deleted: true, 
      partidosEliminados, 
      partidosAvanzados,
      prediccionesActualizadas,
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

// ---------------------------------------------------------------------------
// Solicitudes de participación por torneo
// ---------------------------------------------------------------------------

/**
 * Lista las solicitudes de participación de un torneo, con filtro opcional por estado.
 */
const listSolicitudesByTorneo = async ({ idTorneo, estado }) => {
  const values = [idTorneo];
  let whereEstado = "";

  if (estado) {
    values.push(estado);
    whereEstado = `AND p.estado = $${values.length}`;
  }

  const result = await pool.query(
    `SELECT
      p.id_participacion_equipo,
      p.id_torneo,
      t.nombre AS torneo_nombre,
      p.id_equipo,
      e.nombre AS equipo_nombre,
      p.fecha,
      p.respuesta,
      p.estado,
      p.puntuacion
     FROM participacion_torneo_equipo p
     JOIN torneo t ON t.id_torneo = p.id_torneo
     JOIN equipo e ON e.id_equipo = p.id_equipo
     WHERE p.id_torneo = $1
       ${whereEstado}
     ORDER BY p.id_participacion_equipo DESC`,
    values,
  );

  return result.rows;
};

/* Versión anterior de createSolicitudByTorneo (sin validación de conflictos ni notificación):
const createSolicitudByTorneo = async ({ idTorneo, idEquipo, respuesta }) => {
  const result = await pool.query(
    `INSERT INTO participacion_torneo_equipo (id_torneo, id_equipo, respuesta, estado, puntuacion)
     VALUES ($1, $2, $3::jsonb, 'pendiente', 0)
     RETURNING id_participacion_equipo`,
    [idTorneo, idEquipo, respuesta ? JSON.stringify(respuesta) : null],
  );

  return getParticipacionById(result.rows[0].id_participacion_equipo);
};
*/

/**
 * Crea una solicitud de participación en un torneo por parte de un equipo.
 *
 * Realiza las siguientes acciones dentro de una transacción:
 * 1. Verifica si hay conflictos de usuarios (jugadores que ya están en el torneo con otro equipo).
 * 2. Inserta la solicitud con estado "pendiente".
 * 3. Notifica al organizador del torneo, incluyendo advertencias si se detectaron conflictos.
 *
 * Los conflictos no impiden la creación de la solicitud; solo se informa al organizador.
 *
 * @returns {Object} La participación creada junto con la propiedad `conflictosDetectados`.
 */
const createSolicitudByTorneo = async ({ idTorneo, idEquipo, respuesta }) => {
  // Iniciar transacción (opcional pero recomendado)
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 0. Verificar conflictos de usuarios (avisar pero permitir)
    const conflictosValidacion = await verificarConflictosUsuariosEnTorneo(idTorneo, idEquipo, client);

    // 1. Insertar la solicitud
    const insertResult = await client.query(
      `INSERT INTO participacion_torneo_equipo (id_torneo, id_equipo, respuesta, estado, puntuacion)
       VALUES ($1, $2, $3::jsonb, 'pendiente', 0)
       RETURNING id_participacion_equipo`,
      [idTorneo, idEquipo, respuesta ? JSON.stringify(respuesta) : null]
    );
    const idParticipacion = insertResult.rows[0].id_participacion_equipo;

    // 2. Obtener datos del torneo (nombre y dueño)
    const torneoResult = await client.query(
      `SELECT nombre, id_organizador FROM torneo WHERE id_torneo = $1`,
      [idTorneo]
    );
    if (torneoResult.rows.length === 0) {
      throw new Error('Torneo no encontrado');
    }
    const { nombre: nombreTorneo, id_organizador: idOwner } = torneoResult.rows[0];

    // 3. Obtener nombre del equipo
    const equipoResult = await client.query(
      `SELECT nombre FROM equipo WHERE id_equipo = $1`,
      [idEquipo]
    );
    if (equipoResult.rows.length === 0) {
      throw new Error('Equipo no encontrado');
    }
    const nombreEquipo = equipoResult.rows[0].nombre;

    // 4. Crear la notificación para el dueño del torneo
    let mensajeNotificacion = `El equipo "${nombreEquipo}" ha solicitado unirse a tu torneo "${nombreTorneo}"`;
    if (conflictosValidacion.hayConflicto) {
      const usuariosConflicto = conflictosValidacion.conflictos.map((c) => c.nombre_usuario).join(", ");
      mensajeNotificacion += `\n⚠️ ADVERTENCIA: Los usuarios [${usuariosConflicto}] ya participan en este torneo con otros equipos.`;
    }

    const notificacionData = {
      id_usuario_destino: idOwner,
      tipo: 'solicitud_equipo',
      titulo: `Solicitud de unión al torneo ${nombreTorneo}`,
      mensaje: mensajeNotificacion,
      datos: JSON.stringify({ 
        id_torneo: idTorneo, 
        id_equipo: idEquipo, 
        id_participacion: idParticipacion,
        conflictos: conflictosValidacion.conflictos
      })
    };
    await notificacionesService.crearNotificacion(notificacionData);

    await client.query('COMMIT');

    // 5. Retornar la participación completa con información de conflictos
    const participacion = await getParticipacionById(idParticipacion);
    return {
      ...participacion,
      conflictosDetectados: conflictosValidacion.conflictos,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

/**
 * Decide (acepta o rechaza) una solicitud de participación en un torneo.
 *
 * - Si se rechaza: cambia el estado a "eliminado" y termina.
 * - Si se acepta: valida que no existan conflictos de usuarios (un mismo usuario
 *   participando en el torneo con varios equipos). Si hay conflictos, lanza un error.
 *   Si no hay conflictos, cambia el estado a "jugando".
 *
 * Ambas operaciones usan transacción.
 */
const decideSolicitud = async ({ idParticipacionEquipo, aceptar }) => {
  if (!aceptar) {
    // Rechazar solicitud: solo cambiar estado
    const estado = "eliminado";
    const result = await pool.query(
      `UPDATE participacion_torneo_equipo
       SET estado = $1
       WHERE id_participacion_equipo = $2
       RETURNING id_participacion_equipo`,
      [estado, idParticipacionEquipo],
    );

    if (!result.rowCount) {
      return null;
    }

    return getParticipacionById(idParticipacionEquipo);
  }

  // Aceptar solicitud: validar conflictos antes de confirmar
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Obtener datos de la participación
    const participacionRes = await client.query(
      `SELECT id_participacion_equipo, id_torneo, id_equipo
       FROM participacion_torneo_equipo
       WHERE id_participacion_equipo = $1 FOR UPDATE`,
      [idParticipacionEquipo]
    );

    if (!participacionRes.rowCount) {
      await client.query('ROLLBACK');
      return null;
    }

    const { id_torneo: idTorneo, id_equipo: idEquipo } = participacionRes.rows[0];

    // Verificar conflictos de usuarios
    const conflictosValidacion = await verificarConflictosUsuariosEnTorneo(idTorneo, idEquipo, client);

    if (conflictosValidacion.hayConflicto) {
      await client.query('ROLLBACK');
      const usuariosConflicto = conflictosValidacion.conflictos
        .map((c) => `${c.nombre_usuario} (en equipos: ${c.equipos_en_torneo.map((e) => e.nombre_equipo).join(", ")})`)
        .join("; ");
      throw new Error(
        `No se puede aceptar esta solicitud. Los siguientes usuarios ya participan en este torneo con otros equipos: ${usuariosConflicto}`
      );
    }

    // Sin conflictos: proceder con la aceptación
    const estado = "jugando";
    const result = await client.query(
      `UPDATE participacion_torneo_equipo
       SET estado = $1
       WHERE id_participacion_equipo = $2
       RETURNING id_participacion_equipo`,
      [estado, idParticipacionEquipo],
    );

    if (!result.rowCount) {
      await client.query('ROLLBACK');
      return null;
    }

    await client.query('COMMIT');
    return getParticipacionById(idParticipacionEquipo);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

/**
 * Notifica a todos los miembros de un equipo sobre la decisión
 * (aceptación/rechazo) de su solicitud de participación en un torneo.
 *
 * @param {number} idEquipo - ID del equipo.
 * @param {boolean} aceptada - true si fue aceptada, false si rechazada.
 * @param {number} idParticipacion - ID de la participación (solicitud).
 * @param {number} idTorneo - ID del torneo.
 */
const notificarDecisionMiembros = async ({ idEquipo, aceptada, idParticipacion, idTorneo }) => {
  try {
    const miembrosQuery = await pool.query(
      `SELECT id_usuario FROM pertenece WHERE id_equipo = $1`,
      [idEquipo]
    );
    const miembros = miembrosQuery.rows;

    if (miembros.length === 0) {
      console.warn(`[notificaciones] No se encontraron miembros para el equipo ${idEquipo}.`);
      return;
    }

    const promesas = miembros.map(({ id_usuario }) =>
      notificacionesService.crearNotificacion({
        id_usuario_destino: id_usuario,
        tipo: "decision_solicitud_participacion_torneo",
        titulo: aceptada
          ? "Participación en torneo aceptada"
          : "Participación en torneo rechazada",
        mensaje: aceptada
          ? "Tu solicitud de participación en el torneo ha sido aceptada."
          : "Tu solicitud de participación en el torneo ha sido rechazada.",
        datos: {
          id_participacion: idParticipacion,
          id_torneo: idTorneo,
          id_equipo: idEquipo,
          aceptada,
        },
      })
    );

    await Promise.all(promesas);
    console.log(
      `[notificaciones] Notificaciones enviadas a ${miembros.length} miembros del equipo ${idEquipo}.`
    );
  } catch (notifError) {
    console.error(
      "[notificaciones] Error al notificar decisión de participación:",
      notifError
    );
  }
};

module.exports = {
  listParticipaciones,
  getParticipacionById,
  createParticipacion,
  updateParticipacion,
  deleteParticipacion,
  listSolicitudesByTorneo,
  createSolicitudByTorneo,
  decideSolicitud,
  deleteParticipacionAndConsequences,
  verificarConflictosUsuariosEnTorneo,
  notificarDecisionMiembros,
};