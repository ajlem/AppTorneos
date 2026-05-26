import 'dart:typed_data';

import 'package:http/http.dart' as http;
import 'package:http_parser/http_parser.dart';

import 'package:front/api/api_response.dart';
import 'package:front/api/app_torneos_api_client.dart';
import 'package:front/features/equipos/domain/equipo.dart';
import 'package:front/features/estadisticas/domain/estadisticas_models.dart';

/// API para gestionar equipos y solicitudes de ingreso.
class EquiposApi {
  final AppTorneosApiClient _api;

  /// Crea una instancia de [EquiposApi] con la URL base y un cliente HTTP opcional.
  EquiposApi({required String baseUrl, http.Client? client})
      : _api = AppTorneosApiClient(baseUrl: baseUrl, client: client);

  /// Lista equipos con filtros y paginación opcionales.
  ///
  /// [limit], [offset] para paginación; [nombre] búsqueda por nombre; [categoriaId] filtra por categoría.
  /// Retorna una [ApiResponse] con la lista de [Equipo].
  Future<ApiResponse<List<Equipo>>> listEquipos({
    int? limit,
    int? offset,
    String? nombre,
    int? categoriaId,
  }) async {
    final res = await _api.getRaw(
      '/equipos',
      queryParameters: {
        'limit': limit?.toString(),
        'offset': offset?.toString(),
        'nombre': nombre,
        'categoriaId': categoriaId?.toString(),
      },
    );

    final data = res.data;
    if (data is! List) {
      throw const FormatException('Respuesta inesperada (equipos no es List)');
    }

    final equipos = data
        .whereType<Map>()
        .map((item) => Equipo.fromJson(Map<String, dynamic>.from(item)))
        .toList(growable: false);

    return ApiResponse<List<Equipo>>(data: equipos, meta: res.meta);
  }

  /// Obtiene un equipo por su ID.
  Future<Equipo> getEquipoById(int idEquipo) async {
    final res = await _api.getRaw('/equipos/$idEquipo');
    final data = res.data;
    if (data is! Map) {
      throw const FormatException('Respuesta inesperada (equipo no es Map)');
    }

    return Equipo.fromJson(Map<String, dynamic>.from(data));
  }

  /// Obtiene el historial de Elo de un equipo.
  Future<EloHistorialResponse> getEloHistorialEquipo(int idEquipo) async {
    final res = await _api.getRaw('/equipos/$idEquipo/elo-historial');
    final data = res.data;
    if (data is! Map) {
      throw const FormatException(
        'Respuesta inesperada (elo-historial no es Map)',
      );
    }

    return EloHistorialResponse.fromJson(Map<String, dynamic>.from(data));
  }

  /// Crea un nuevo equipo.
  Future<Equipo> createEquipo(EquipoCreate payload) async {
    final res = await _api.postRaw('/equipos', body: payload.toJson());
    final data = res.data;
    if (data is! Map) {
      throw const FormatException('Respuesta inesperada (equipo no es Map)');
    }

    return Equipo.fromJson(Map<String, dynamic>.from(data));
  }

  /// Crea un nuevo equipo con soporte de subida de icono (multipart/form-data).
  ///
  /// [imageBytes] es el contenido binario de la imagen y [imageName] su nombre original.
  /// Si [imageBytes] es null, la petición se envía sin fichero.
  Future<Equipo> createEquipoMultipart(
    EquipoCreate payload, {
    Uint8List? imageBytes,
    String? imageName,
  }) async {
    final fields = <String, String>{};
    payload.toJson().forEach((key, value) {
      if (value != null) fields[key] = value.toString();
    });

    final files = <http.MultipartFile>[];
    if (imageBytes != null && imageBytes.isNotEmpty) {
      files.add(
        http.MultipartFile.fromBytes(
          'icono',
          imageBytes,
          filename: imageName ?? 'equipo.png',
          contentType: _guessImageMediaType(imageName),
        ),
      );
    }

    final res = await _api.postMultipartRaw('/equipos', fields: fields, files: files.isEmpty ? null : files);
    final data = res.data;
    if (data is! Map) {
      throw const FormatException('Respuesta inesperada (equipo no es Map)');
    }

    return Equipo.fromJson(Map<String, dynamic>.from(data));
  }

  MediaType _guessImageMediaType(String? fileName) {
    final name = (fileName ?? '').toLowerCase();
    if (name.endsWith('.png')) return MediaType('image', 'png');
    if (name.endsWith('.webp')) return MediaType('image', 'webp');
    if (name.endsWith('.gif')) return MediaType('image', 'gif');
    if (name.endsWith('.jpg') || name.endsWith('.jpeg')) {
      return MediaType('image', 'jpeg');
    }
    return MediaType('application', 'octet-stream');
  }

  /// Actualiza un equipo existente.
  Future<Equipo> updateEquipo(int idEquipo, EquipoUpdate payload) async {
    final res = await _api.putRaw('/equipos/$idEquipo', body: payload.toJson());
    final data = res.data;
    if (data is! Map) {
      throw const FormatException('Respuesta inesperada (equipo no es Map)');
    }

    return Equipo.fromJson(Map<String, dynamic>.from(data));
  }

  /// Elimina un equipo.
  ///
  /// Retorna `true` si se eliminó correctamente, `false` en caso contrario
  /// (según el campo `deleted` de la respuesta).
  Future<bool> deleteEquipo(int idEquipo) async {
    final res = await _api.deleteRaw('/equipos/$idEquipo');
    final data = res.data;

    if (data is Map) {
      final deleted = data['deleted'];
      if (deleted is bool) return deleted;
    }

    return true;
  }

  /// Obtiene los equipos de un usuario por su ID usando la ruta `/equipos/usuario/<idUsuario>`.
  Future<ApiResponse<List<Equipo>>> getEquiposByUsuario(int idUsuario) async {
    final res = await _api.getRaw('/equipos/usuario/$idUsuario');
    final data = res.data;
    if (data is! List) {
      throw const FormatException('Respuesta inesperada (equipos no es List)');
    }
    final equipos = data
        .whereType<Map>()
        .map((item) => Equipo.fromJson(Map<String, dynamic>.from(item)))
        .toList(growable: false);
    return ApiResponse<List<Equipo>>(data: equipos, meta: res.meta);
  }

  /// Envía una solicitud para unirse a un equipo.
  ///
  /// [idEquipo] identifica el equipo, [descripcion] es un texto opcional,
  /// [token] es el JWT de autorización.
  /// Retorna la respuesta del servidor como mapa.
  Future<Map<String, dynamic>> solicitarIngresoEquipo({
    required int idEquipo,
    required String descripcion,
    required String token,
  }) async {
    final res = await _api.postRaw(
      '/equipos/$idEquipo/solicitudes',
      body: {
        'descripcion': descripcion,
      },
      headers: {'Authorization': 'Bearer $token'},
    );
    if (res.data is Map<String, dynamic>) {
      return res.data as Map<String, dynamic>;
    }
    throw const FormatException('Respuesta inesperada al solicitar ingreso');
  }

  /// Lista las solicitudes de ingreso a un equipo, pudiendo filtrar por estado.
  ///
  /// [idEquipo] y [token] son obligatorios. [estado] puede ser "pendiente", etc.
  Future<List<Map<String, dynamic>>> listSolicitudesIngresoEquipo({
    required int idEquipo,
    required String token,
    String? estado,
  }) async {
    final res = await _api.getRaw(
      '/equipos/$idEquipo/solicitudes',
      headers: {'Authorization': 'Bearer $token'},
      queryParameters: estado == null ? null : {'estado': estado},
    );

    if (res.data is! List) {
      throw const FormatException('Respuesta inesperada (solicitudes no es List)');
    }

    return (res.data as List)
        .whereType<Map>()
        .map((item) => Map<String, dynamic>.from(item))
        .toList(growable: false);
  }

  /// Acepta o rechaza una solicitud de ingreso a un equipo.
  ///
  /// [idSolicitudEquipo] identifica la solicitud, [aceptar] indica la decisión,
  /// [token] es el JWT de autorización.
  Future<Map<String, dynamic>> decidirSolicitudIngresoEquipo({
    required int idSolicitudEquipo,
    required bool aceptar,
    required String token,
  }) async {
    final res = await _api.patchRaw(
      '/equipos/solicitudes/$idSolicitudEquipo/decision',
      body: {'aceptar': aceptar},
      headers: {'Authorization': 'Bearer $token'},
    );

    if (res.data is Map<String, dynamic>) {
      return res.data as Map<String, dynamic>;
    }

    throw const FormatException('Respuesta inesperada al decidir solicitud');
  }
}