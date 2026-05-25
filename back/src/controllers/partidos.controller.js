/**
 * Controlador de Partidos
 * =======================
 * Gestiona las peticiones HTTP relacionadas con partidos: listado, detalle,
 * creación, modificación, eliminación, predicción y registro de puntuaciones.
 * 
 * Incluye lógica propia para conversión de formatos de fecha/hora.
 */

const partidosService = require("../services/partidos.service");
const {
  ok,
  created,
  parsePositiveInt,
  parsePagination,
  requireFields,
  asyncHandler,
} = require("../utils/http");
const { AppError } = require("../utils/errors");

/**
 * Función auxiliar para convertir una hora en formato AM/PM a 24 horas.
 * Ejemplos: "2:30 PM" -> "14:30", "9:15 AM" -> "09:15", "14:30" -> "14:30" (sin cambio).
 * 
 * DEAD CODE / CÓDIGO MUERTO? Esta función está definida pero no se usa en ninguna parte del controlador.
 */
/*const convertirHoraA24 = (horaStr) => {
  if (!horaStr || typeof horaStr !== 'string') return horaStr;
  
  const trimmed = horaStr.trim();
  
  // Si no contiene AM/PM, asumir que ya está en 24 horas
  if (!trimmed.match(/\s*(AM|PM|am|pm)/i)) {
    return trimmed;
  }

  // Parsear formato AM/PM
  const match = trimmed.match(/^(\d{1,2}):(\d{2})\s*(AM|PM|am|pm)$/i);
  if (!match) {
    return trimmed; // No se puede parsear, devolver como está
  }

  let [, horasStr, minutosStr, periodo] = match;
  let horas = parseInt(horasStr, 10);
  const minutos = parseInt(minutosStr, 10);

  if (periodo.toUpperCase() === 'PM' && horas !== 12) {
    horas += 12;
  } else if (periodo.toUpperCase() === 'AM' && horas === 12) {
    horas = 0;
  }

  return `${horas.toString().padStart(2, '0')}:${minutos.toString().padStart(2, '0')}`;
};*/

// -------------------------------------------
// Consultas de partidos
// -------------------------------------------

/**
 * Lista partidos con paginación. Filtros opcionales: torneoId, estado.
 */
const listPartidos = asyncHandler(async (req, res) => {
  const { limit, offset } = parsePagination(req.query);
  const data = await partidosService.listPartidos({
    limit,
    offset,
    torneoId: req.query.torneoId,
    estado: req.query.estado,
  });

  ok(res, data, { limit, offset, count: data.length });
});

/**
 * Obtiene un partido por su ID.
 */
const getPartidoById = asyncHandler(async (req, res) => {
  const idPartido = parsePositiveInt(req.params.id, "id");
  const data = await partidosService.getPartidoById(idPartido);

  if (!data) {
    throw new AppError(404, "Partido no encontrado");
  }

  ok(res, data);
});

/**
 * Obtiene la predicción de un partido.
 * Permite un parámetro 'scale' para ajustar la escala del resultado.
 */
const getPrediccionPartido = asyncHandler(async (req, res) => {
  const idPartido = parsePositiveInt(req.params.id, "id");
  const scaleRaw = req.query.scale;
  const scale = scaleRaw == null ? null : Number(scaleRaw);

  const data = await partidosService.getPrediccionPartido(idPartido, {
    scale: scale == null || Number.isNaN(scale) ? undefined : scale,
  });

  if (!data) {
    throw new AppError(404, "Partido no encontrado");
  }

  ok(res, data);
});

// -------------------------------------------
// Creación y modificación
// -------------------------------------------

/**
 * Crea un nuevo partido. Requiere id_torneo y fecha_hora.
 */
const createPartido = asyncHandler(async (req, res) => {
  requireFields(req.body, ["id_torneo", "fecha_hora"]);
  const data = await partidosService.createPartido(req.body);
  created(res, data);
});

/**
 * Actualiza los datos de un partido existente.
 * 
 * Lógica especial para la modificación de la fecha:
 *  - Solo se permite si el partido está en estado "planificado".
 *  - Solo el organizador del torneo puede cambiarla.
 *  - Se realiza una conversión de formato si la fecha viene con AM/PM.
 * 
 */
const updatePartido = asyncHandler(async (req, res) => {
  const idPartido = parsePositiveInt(req.params.id, "id");
  const partido = await partidosService.getPartidoById(idPartido);
  if (!partido) throw new AppError(404, "Partido no encontrado");

  // Si se intenta modificar la fecha/hora, validar que:
  // 1. El partido está en estado "planificado"
  // 2. Solo el organizador del torneo puede hacerlo
  if (req.body && req.body.fecha_hora !== undefined) {
    if (partido.estado !== "planificado") {
      throw new AppError(
        400,
        `No se puede modificar la fecha de un partido en estado "${partido.estado}". Solo se permiten cambios en partidos planificados.`
      );
    }

    // Importación dinámica del servicio de torneos (MEJORABLE)
    const torneo = await require("../services/torneos.service").getTorneoById(
      partido.id_torneo
    );
    if (!req.user || torneo.id_organizador !== req.user.id_usuario) {
      throw new AppError(
        403,
        "No tienes permiso para modificar la fecha del partido"
      );
    }

    // Validar que la fecha sea un datetime válido (puede venir en formato AM/PM o ISO)
    let fechaHoraAjustada = req.body.fecha_hora;

    // Si contiene AM/PM, requiere conversión especial
    if (fechaHoraAjustada && typeof fechaHoraAjustada === 'string' && fechaHoraAjustada.match(/\s*(AM|PM|am|pm)/i)) {
      // Formato esperado: "YYYY-MM-DD HH:MM AM/PM" o similar
      // Intentar parsear y reconstruir como ISO
      try {
        // Buscar patrón: fecha + hora AM/PM
        const match = fechaHoraAjustada.match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{1,2}):(\d{2})\s*(AM|PM|am|pm)$/);
        if (!match) {
          // Intentar con slash: DD/MM/YYYY HH:MM AM/PM
          const matchSlash = fechaHoraAjustada.match(/^(\d{1,2})\/(\d{2})\/(\d{4})\s+(\d{1,2}):(\d{2})\s*(AM|PM|am|pm)$/);
          if (matchSlash) {
            const [, day, month, year, horaStr, minutos, periodo] = matchSlash;
            let hora = parseInt(horaStr, 10);
            if (periodo.toUpperCase() === 'PM' && hora !== 12) {
              hora += 12;
            } else if (periodo.toUpperCase() === 'AM' && hora === 12) {
              hora = 0;
            }
            fechaHoraAjustada = `${year}-${month}-${day}T${hora.toString().padStart(2, '0')}:${minutos}:00.000Z`;
          }
        } else {
          const [, year, month, day, horaStr, minutos, periodo] = match;
          let hora = parseInt(horaStr, 10);
          if (periodo.toUpperCase() === 'PM' && hora !== 12) {
            hora += 12;
          } else if (periodo.toUpperCase() === 'AM' && hora === 12) {
            hora = 0;
          }
          fechaHoraAjustada = `${year}-${month}-${day}T${hora.toString().padStart(2, '0')}:${minutos}:00.000Z`;
        }
      } catch (e) {
        // Si no se puede convertir, dejar como está y dejar que falle la validación siguiente
      }
    }

    // Validar que la fecha sea un datetime válido
    const nuevaFecha = new Date(fechaHoraAjustada);
    if (isNaN(nuevaFecha.getTime())) {
      throw new AppError(
        400,
        "fecha_hora debe ser una fecha válida en formato ISO (YYYY-MM-DDTHH:MM:SS) o ISO con AM/PM"
      );
    }

    // Asignar la fecha ajustada al payload
    req.body.fecha_hora = fechaHoraAjustada;
  }

  const data = await partidosService.updatePartido(idPartido, req.body || {});

  if (!data) {
    throw new AppError(404, "Partido no encontrado");
  }

  ok(res, data);
});

// -------------------------------------------
// Eliminación
// -------------------------------------------

/**
 * Elimina un partido por su ID.
 */
const deletePartido = asyncHandler(async (req, res) => {
  const idPartido = parsePositiveInt(req.params.id, "id");
  const deleted = await partidosService.deletePartido(idPartido);

  if (!deleted) {
    throw new AppError(404, "Partido no encontrado");
  }

  ok(res, { deleted: true });
});

// -------------------------------------------
// Registro de puntuaciones por el árbitro
// -------------------------------------------

/**
 * Registra las puntuaciones de un partido (usado por el árbitro).
 * Valida que se envíe un array de puntuaciones con id_participacion_equipo y
 * al menos punto o posición.
 * 
 * MEJORABLE (AUTH): No verifica que el árbitro esté autorizado.
 */
const registrarPuntuacionesArbitro = asyncHandler(async (req, res) => {
  const idPartido = parsePositiveInt(req.params.id, "id");

  if (!Array.isArray(req.body.puntuaciones) || !req.body.puntuaciones.length) {
    throw new AppError(
      400,
      "puntuaciones debe ser un array con al menos un elemento",
    );
  }

  req.body.puntuaciones.forEach((item) => {
    if (
      item.id_participacion_equipo === undefined ||
      (item.punto === undefined && item.posicion === undefined)
    ) {
      throw new AppError(
        400,
        "Cada elemento debe incluir id_participacion_equipo y al menos punto o posicion",
      );
    }
  });

  const data = await partidosService.registrarPuntuacionesArbitro({
    idPartido,
    puntuaciones: req.body.puntuaciones,
    idArbitroTorneo: req.body.id_arbitro_torneo,
    acta: req.body.acta,
  });

  if (!data) {
    throw new AppError(404, "Partido no encontrado");
  }

  ok(res, data);
});

module.exports = {
  listPartidos,
  getPartidoById,
  getPrediccionPartido,
  createPartido,
  updatePartido,
  deletePartido,
  registrarPuntuacionesArbitro,
};