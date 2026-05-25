import 'package:http/http.dart' as http;

import 'package:front/api/api_response.dart';
import 'package:front/api/app_torneos_api_client.dart';
import 'package:front/features/calendario/domain/calendario_models.dart';

/// API para obtener el calendario de un usuario.
class CalendarioApi {
  final AppTorneosApiClient _api;

  /// Crea una instancia de [CalendarioApi] con la URL base y un cliente HTTP opcional.
  CalendarioApi({required String baseUrl, http.Client? client})
      : _api = AppTorneosApiClient(baseUrl: baseUrl, client: client);

  /// Obtiene el calendario de un usuario por su ID.
  ///
  /// [idUsuario] es el identificador del usuario.
  /// [desde] y [hasta] permiten filtrar por rango de fechas (opcional).
  /// [limit] y [offset] controlan la paginación.
  ///
  /// Retorna una [ApiResponse] con los datos del calendario.
  /// Lanza [FormatException] si la respuesta no es un mapeado.
  Future<ApiResponse<CalendarioUsuarioResponse>> getCalendarioUsuario(
    int idUsuario, {
    String? desde,
    String? hasta,
    int? limit,
    int? offset,
  }) async {
    final res = await _api.getRaw(
      '/usuarios/$idUsuario/calendario',
      queryParameters: {
        'desde': desde,
        'hasta': hasta,
        'limit': limit?.toString(),
        'offset': offset?.toString(),
      },
    );

    final data = res.data;
    if (data is! Map) {
      throw const FormatException('Respuesta inesperada (calendario no es Map)');
    }

    return ApiResponse<CalendarioUsuarioResponse>(
      data: CalendarioUsuarioResponse.fromJson(Map<String, dynamic>.from(data)),
      meta: res.meta,
    );
  }
}