import 'package:http/http.dart' as http;

import 'package:front/api/api_response.dart';
import 'package:front/api/app_torneos_api_client.dart';
import 'package:front/features/partidos/domain/partido.dart';
import 'package:front/features/partidos/domain/partido_prediccion.dart';

/// API para gestionar partidos, puntuaciones y predicciones.
class PartidosApi {
  final AppTorneosApiClient _api;

  /// Crea una instancia de [PartidosApi] con la URL base y un cliente HTTP opcional.
  PartidosApi({required String baseUrl, http.Client? client})
      : _api = AppTorneosApiClient(baseUrl: baseUrl, client: client);

  /// Lista partidos con filtros opcionales.
  Future<ApiResponse<List<Partido>>> listPartidos({
    int? limit,
    int? offset,
    int? torneoId,
    String? estado,
  }) async {
    final res = await _api.getRaw(
      '/partidos',
      queryParameters: {
        'limit': limit?.toString(),
        'offset': offset?.toString(),
        'torneoId': torneoId?.toString(),
        'estado': estado,
      },
    );

    final data = res.data;
    if (data is! List) {
      throw const FormatException('Respuesta inesperada (partidos no es List)');
    }

    final partidos = data
        .whereType<Map>()
        .map((item) => Partido.fromJson(Map<String, dynamic>.from(item)))
        .toList(growable: false);

    return ApiResponse<List<Partido>>(data: partidos, meta: res.meta);
  }

  /// Obtiene un partido por su ID.
  Future<Partido> getPartidoById(int idPartido) async {
    final res = await _api.getRaw('/partidos/$idPartido');
    final data = res.data;
    if (data is! Map) {
      throw const FormatException('Respuesta inesperada (partido no es Map)');
    }

    return Partido.fromJson(Map<String, dynamic>.from(data));
  }

  /// Crea un nuevo partido.
  Future<Partido> createPartido(PartidoCreate payload) async {
    final res = await _api.postRaw('/partidos', body: payload.toJson());
    final data = res.data;
    if (data is! Map) {
      throw const FormatException('Respuesta inesperada (partido no es Map)');
    }

    return Partido.fromJson(Map<String, dynamic>.from(data));
  }

  /// Actualiza un partido existente. Opcionalmente incluye token de autorización.
  Future<Partido> updatePartido(
    int idPartido,
    PartidoUpdate payload, {
    String? token,
  }) async {
    final res = await _api.putRaw(
      '/partidos/$idPartido',
      body: payload.toJson(),
      headers: token == null ? null : {'Authorization': 'Bearer $token'},
    );
    final data = res.data;
    if (data is! Map) {
      throw const FormatException('Respuesta inesperada (partido no es Map)');
    }

    return Partido.fromJson(Map<String, dynamic>.from(data));
  }

  /// Elimina un partido.
  ///
  /// Retorna `true` si se eliminó correctamente (según campo `deleted`).
  Future<bool> deletePartido(int idPartido) async {
    final res = await _api.deleteRaw('/partidos/$idPartido');
    final data = res.data;

    if (data is Map) {
      final deleted = data['deleted'];
      if (deleted is bool) return deleted;
    }

    return true;
  }

  /// Registra las puntuaciones de un partido por parte de un árbitro.
  ///
  /// [idPartido] identifica el partido; [payload] contiene las puntuaciones.
  Future<RegistrarPuntuacionesResult> registrarPuntuacionesArbitro({
    required int idPartido,
    required RegistrarPuntuacionesPayload payload,
  }) async {
    final res = await _api.postRaw(
      '/partidos/$idPartido/puntuaciones',
      body: payload.toJson(),
    );

    final data = res.data;
    if (data is! Map) {
      throw const FormatException(
        'Respuesta inesperada (registrar puntuaciones no es Map)',
      );
    }

    return RegistrarPuntuacionesResult.fromJson(
      Map<String, dynamic>.from(data),
    );
  }

  /// Obtiene la predicción para un partido.
  ///
  /// [idPartido] identifica el partido; [scale] es un factor de escala opcional.
  Future<PartidoPrediccion> fetchPrediccionPartido(
    int idPartido, {
    double? scale,
  }) async {
    final res = await _api.getRaw(
      '/partidos/$idPartido/prediccion',
      queryParameters: {
        'scale': scale?.toString(),
      },
    );

    final data = res.data;
    if (data is! Map) {
      throw const FormatException('Respuesta inesperada (predicción no es Map)');
    }

    return PartidoPrediccion.fromJson(Map<String, dynamic>.from(data));
  }
}