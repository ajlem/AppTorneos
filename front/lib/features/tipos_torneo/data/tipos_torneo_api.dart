import 'package:front/api/api_response.dart';
import 'package:front/api/app_torneos_api_client.dart';
import 'package:front/features/tipos_torneo/domain/tipo_torneo.dart';

/// API para listar tipos de torneo.
class TiposTorneoApi {
  final AppTorneosApiClient _client;

  /// URL base del backend (almacenada para referencia).
  final String baseUrl;

  /// Crea una instancia de [TiposTorneoApi] con la URL base.
  TiposTorneoApi({required this.baseUrl})
      : _client = AppTorneosApiClient(baseUrl: baseUrl);

  /// Obtiene la lista de tipos de torneo con paginación opcional.
  Future<ApiResponse<List<TipoTorneo>>> listTiposTorneo({
    int? limit,
    int? offset,
  }) async {
    final res = await _client.getRaw(
      '/tipos-torneo',
      queryParameters: {
        if (limit != null) 'limit': '$limit',
        if (offset != null) 'offset': '$offset',
      },
    );

    final data = (res.data as List<dynamic>)
        .map((e) => TipoTorneo.fromJson(e as Map<String, dynamic>))
        .toList();

    return ApiResponse(data: data, meta: res.meta);
  }
}