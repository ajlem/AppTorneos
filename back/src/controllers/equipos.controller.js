/**
 * Controlador de Equipos
 * ======================
 * Gestiona las peticiones HTTP relacionadas con equipos: CRUD, icono,
 * historial de Elo, solicitudes de ingreso y gestión de miembros.
 *
 * Incluye lógica de archivos y autorización por entrenador.
 */

const equiposService = require("../services/equipos.service");
const usuariosService = require("../services/usuarios.service");
const notificacionesService = require("../services/notificaciones.service");
const {
  ok,
  created,
  parsePositiveInt,
  parsePagination,
  requireFields,
  asyncHandler,
} = require("../utils/http");
const { AppError } = require("../utils/errors");
const fs = require("fs");
const path = require("path");
// Configuración de iconos (directorio e icono por defecto)
const {
  EQUIPO_ICONS_DIR,
  DEFAULT_EQUIPO_ICON,
} = require("../middleware/upload-equipo-icon");

/**
 * Añade al objeto equipo la URL pública de su icono.
 */
const withIconUrl = (equipo) => {
  if (!equipo) {
    return equipo;
  }
  return {
    ...equipo,
    icono_url: `/api/v1/equipos/${equipo.id_equipo}/icono`,
  };
};

// -------------------------------------------
// Icono del equipo
// -------------------------------------------

/**
 * Sirve el icono de un equipo.
 * Prioridad:
 *  1. Imagen almacenada en binario (icono_bin) en BD.
 *  2. Archivo físico (campo icono con nombre de archivo).
 *  3. Icono por defecto (DEFAULT_EQUIPO_ICON).
 *
 * (MEJORABLE:  Uso de fs síncrono en las comprobaciones de existencia.)
 */
const getEquipoIcono = asyncHandler(async (req, res) => {
  const idEquipo = parsePositiveInt(req.params.id, "id");
  const icono = await equiposService.getEquipoIcono(idEquipo);

  // Caso 1: icono binario
  if (icono?.icono_bin) {
    const mime = icono.icono_mime || "application/octet-stream";
    return res.type(mime).send(icono.icono_bin);
  }

  // Caso 2: archivo físico
  if (icono?.icono) {
    const imgPath = path.join(EQUIPO_ICONS_DIR, icono.icono);
    if (fs.existsSync(imgPath)) {
      return res.sendFile(imgPath);
    }
  }

  // Caso 3: fallback a icono por defecto
  const fallbackPath = path.join(EQUIPO_ICONS_DIR, DEFAULT_EQUIPO_ICON);
  if (!fs.existsSync(fallbackPath)) {
    return res
      .status(404)
      .json({ ok: false, error: { message: "Icono no encontrado" } });
  }

  return res.sendFile(fallbackPath);
});

// -------------------------------------------
// CRUD de equipos
// -------------------------------------------

/**
 * Lista equipos con paginación. Filtros opcionales: nombre, categoriaId.
 */
const listEquipos = asyncHandler(async (req, res) => {
  const { limit, offset } = parsePagination(req.query);
  const data = await equiposService.listEquipos({
    limit,
    offset,
    nombre: req.query.nombre,
    categoriaId: req.query.categoriaId,
  });

  const enriched = data.map(withIconUrl);
  ok(res, enriched, { limit, offset, count: enriched.length });
});

/**
 * Obtiene un equipo por su ID, enriqueciéndolo con la URL del icono.
 */
const getEquipoById = asyncHandler(async (req, res) => {
  const idEquipo = parsePositiveInt(req.params.id, "id");
  const data = await equiposService.getEquipoById(idEquipo);

  if (!data) {
    throw new AppError(404, "Equipo no encontrado");
  }

  ok(res, withIconUrl(data));
});

/**
 * Obtiene el historial de Elo de un equipo.
 */
const getEloHistorialEquipo = asyncHandler(async (req, res) => {
  const idEquipo = parsePositiveInt(req.params.idEquipo, "idEquipo");
  const data = await equiposService.getEloHistorialEquipo(idEquipo);

  if (!data) {
    throw new AppError(404, "Equipo no encontrado");
  }

  ok(res, data);
});

/**
 * Crea un nuevo equipo.
 * Requiere nombre e id_categoria. El usuario puede venir del cuerpo.
 * Si se sube un icono, lo asigna. En caso de error, elimina el archivo.
 *
 * MEJORABLE (AUTH): El id_usuario se toma de req.body en lugar del token de autenticación,
 * lo que permite suplantación. Además, se usa fs síncrono en la limpieza.
 */
const createEquipo = asyncHandler(async (req, res) => {
  requireFields(req.body, ["nombre", "id_categoria"]);
  const payload = {
    ...req.body,
    id_categoria: parsePositiveInt(req.body.id_categoria, "id_categoria"),
  };

  // Si se envía id_usuario, se permite (posible agujero de seguridad)
  if (req.body.id_usuario !== undefined && req.body.id_usuario !== null) {
    payload.id_usuario = parsePositiveInt(req.body.id_usuario, "id_usuario");
  }

  payload.icono = req.file ? req.file.filename : null;
  let data;
  try {
    data = await equiposService.createEquipo(payload);
  } catch (error) {
    if (req.file) {
      const imgPath = path.join(EQUIPO_ICONS_DIR, req.file.filename);
      if (fs.existsSync(imgPath)) {
        fs.unlinkSync(imgPath);
      }
    }
    throw error;
  }
  created(res, withIconUrl(data));
});

/**
 * Actualiza un equipo sin verificación de autorización.
 */
const updateEquipo = asyncHandler(async (req, res) => {
  const idEquipo = parsePositiveInt(req.params.id, "id");
  const data = await equiposService.updateEquipo(idEquipo, req.body || {});

  if (!data) {
    throw new AppError(404, "Equipo no encontrado");
  }

  ok(res, data);
});

/**
 * Elimina un equipo sin verificación de autorización.
 */
const deleteEquipo = asyncHandler(async (req, res) => {
  const idEquipo = parsePositiveInt(req.params.id, "id");
  const deleted = await equiposService.deleteEquipo(idEquipo);

  if (!deleted) {
    throw new AppError(404, "Equipo no encontrado");
  }

  ok(res, { deleted: true });
});

/**
 * Obtiene los equipos de un usuario (por ID en URL).
 * MEJORABLE (AUTH): No comprueba que el usuario autenticado coincida con el solicitado.
 */
const getEquiposByUsuario = asyncHandler(async (req, res) => {
  const idUsuario = parsePositiveInt(req.params.idUsuario, "idUsuario");
  const data = await equiposService.getEquiposByUsuario(idUsuario);
  ok(res, data);
});

// -------------------------------------------
// Solicitudes de ingreso al equipo
// -------------------------------------------

/**
 * Crea una solicitud de ingreso a un equipo por parte del usuario autenticado.
 * Requiere descripción.
 */
const createSolicitudIngresoEquipo = asyncHandler(async (req, res) => {
  const idEquipo = parsePositiveInt(req.params.idEquipo, "idEquipo");
  requireFields(req.body, ["descripcion"]);

  const idUsuarioSolicitante = parsePositiveInt(req.user.id_usuario, "id_usuario");
  const data = await equiposService.createSolicitudIngresoEquipo({
    idEquipo,
    idUsuario: idUsuarioSolicitante,
    respuesta: {
      descripcion: String(req.body.descripcion || "").trim(),
    },
  });

  // Notificar al dueño del equipo (usuario creador del equipo)
  try {
    const equipo = await equiposService.getEquipoById(idEquipo);
    if (equipo && equipo.id_equipo) {
      // Buscar el usuario creador (primer entrenador activo)
      const result = await usuariosService.listUsuarios({
        limit: 1,
        offset: 0,
        // No filtro, se busca por pertenencia
      });
      // Alternativamente, buscar el entrenador activo
      const entrenadorRes = await equiposService.isEntrenadorActivo({ idEquipo, idUsuario: equipo.id_usuario });
      let idUsuarioDueno = equipo.id_usuario;
      if (!idUsuarioDueno && entrenadorRes) {
        idUsuarioDueno = entrenadorRes.id_usuario;
      }
      if (idUsuarioDueno && idUsuarioDueno !== idUsuarioSolicitante) {
        await notificacionesService.crearNotificacion({
          id_usuario_destino: idUsuarioDueno,
          tipo: "solicitud_equipo",
          titulo: `Nueva solicitud para unirse a tu equipo ${equipo.nombre}`,
          mensaje: `El usuario con ID ${idUsuarioSolicitante} ha solicitado unirse a tu equipo ${equipo.nombre}.`,
          datos: { id_equipo: idEquipo, id_usuario_solicitante: idUsuarioSolicitante, id_solicitud: data.id_solicitud_equipo },
        });
      }
    }
  } catch (err) {
    // No romper la funcionalidad principal si falla la notificación
    console.error("Error enviando notificación de solicitud de equipo:", err);
  }

  created(res, data);
});

/**
 * Lista las solicitudes de ingreso de un equipo.
 * Solo el entrenador del equipo puede verlas.
 */
const listSolicitudesIngresoEquipo = asyncHandler(async (req, res) => {
  const idEquipo = parsePositiveInt(req.params.idEquipo, "idEquipo");
  const idUsuario = parsePositiveInt(req.user.id_usuario, "id_usuario");

  const isEntrenador = await equiposService.isEntrenadorActivo({
    idEquipo,
    idUsuario,
  });

  if (!isEntrenador) {
    throw new AppError(
      403,
      "Solo el entrenador del equipo puede ver solicitudes",
    );
  }

  const data = await equiposService.listSolicitudesIngresoEquipo({
    idEquipo,
    estado: req.query.estado,
  });

  ok(res, data, { count: data.length });
});

/**
 * Lista las solicitudes de ingreso del usuario autenticado.
 * Se asegura de que el usuario solo vea las suyas propias.
 */
const listSolicitudesIngresoUsuario = asyncHandler(async (req, res) => {
  const idUsuario = parsePositiveInt(req.params.idUsuario, "idUsuario");
  const authIdUsuario = parsePositiveInt(req.user.id_usuario, "id_usuario");

  if (idUsuario !== authIdUsuario) {
    throw new AppError(403, "Solo puedes ver tus propias solicitudes");
  }

  const data = await equiposService.listSolicitudesIngresoUsuario({
    idUsuario,
    estado: req.query.estado,
  });

  ok(res, data, { count: data.length });
});

/**
 * Decide (acepta/rechaza) una solicitud de ingreso al equipo.
 * Solo el entrenador del equipo puede hacerlo.
 */
const decidirSolicitudIngresoEquipo = asyncHandler(async (req, res) => {
  const idSolicitudEquipo = parsePositiveInt(
    req.params.idSolicitudEquipo,
    "idSolicitudEquipo",
  );

  if (typeof req.body.aceptar !== "boolean") {
    throw new AppError(400, "aceptar debe ser booleano");
  }

  const idEntrenadorDecisor = parsePositiveInt(
    req.user.id_usuario,
    "id_usuario",
  );

  const solicitud =
    await equiposService.getSolicitudIngresoById(idSolicitudEquipo);
  if (!solicitud) {
    throw new AppError(404, "Solicitud de ingreso no encontrada");
  }

  const isEntrenador = await equiposService.isEntrenadorActivo({
    idEquipo: parsePositiveInt(solicitud.id_equipo, "id_equipo"),
    idUsuario: idEntrenadorDecisor,
  });

  if (!isEntrenador) {
    throw new AppError(
      403,
      "Solo el entrenador del equipo puede decidir solicitudes",
    );
  }

  const data = await equiposService.decideSolicitudIngresoEquipo({
    idSolicitudEquipo,
    aceptar: req.body.aceptar,
    idEntrenadorDecisor,
  });

  // Notificar al usuario solicitante sobre la decisión
  try {
    if (solicitud && solicitud.id_usuario) {
      await notificacionesService.crearNotificacion({
        id_usuario_destino: solicitud.id_usuario,
        tipo: "solicitud_equipo_respuesta",
        titulo: `Tu solicitud para unirte al equipo ${solicitud.equipo_nombre} ha sido ${req.body.aceptar ? "aceptada" : "rechazada"}`,
        mensaje: req.body.aceptar
          ? `¡Felicidades! Has sido aceptado en el equipo ${solicitud.equipo_nombre}.`
          : `Tu solicitud para unirte al equipo ${solicitud.equipo_nombre} ha sido rechazada.`,
        datos: { id_equipo: solicitud.id_equipo, id_solicitud: idSolicitudEquipo, aceptada: req.body.aceptar },
      });
    }
  } catch (err) {
    // No romper la funcionalidad principal si falla la notificación
    console.error("Error enviando notificación de decisión de solicitud de equipo:", err);
  }

  if (!data) {
    throw new AppError(404, "Solicitud de ingreso no encontrada");
  }

  ok(res, data);
});

module.exports = {
  listEquipos,
  getEquipoById,
  getEloHistorialEquipo,
  createEquipo,
  updateEquipo,
  deleteEquipo,
  getEquiposByUsuario,
  createSolicitudIngresoEquipo,
  listSolicitudesIngresoEquipo,
  listSolicitudesIngresoUsuario,
  decidirSolicitudIngresoEquipo,
  getEquipoIcono,
};