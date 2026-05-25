import 'dart:convert';

import 'package:http/http.dart' as http;

import 'package:front/api/api_exception.dart';
import 'package:front/api/api_meta.dart';
import 'package:front/api/api_response.dart';

/// Cliente HTTP para interactuar con el backend de AppTorneos.
///
/// Maneja la construcción de URIs, el envío de peticiones (GET, POST, PUT, PATCH,
/// DELETE, multipart) y el parseo de respuestas estandarizadas en [ApiResponse].
/// Lanza [ApiException] en caso de errores de red o respuestas con código de estado
/// de error.
class AppTorneosApiClient {
  /// URL base del backend (de momento, localhost).
  final String baseUrl;

  /// Cliente HTTP inyectable, por defecto [http.Client].
  final http.Client _client;

  /// Crea una instancia del cliente API.
  ///
  /// [baseUrl] es la raíz del servidor. Se normaliza eliminando barras finales.
  /// Si no se proporciona [client], se utiliza una instancia de [http.Client].
  AppTorneosApiClient({required this.baseUrl, http.Client? client})
      : _client = client ?? http.Client();

  /// Versión normalizada de [baseUrl] sin barras diagonales al final.
  String get _normalizedBaseUrl => baseUrl.replaceAll(RegExp(r'/+$'), '');

  /// Construye un [Uri] completo a partir de una ruta relativa y parámetros de consulta.
  ///
  /// Se asegura de que la URL final tenga el prefijo `/api/v1` a menos que [baseUrl]
  /// ya lo contenga. Los parámetros de consulta nulos o con strings vacíos se filtran.
  Uri buildUri(String path, {Map<String, String?>? queryParameters}) {
    final base = _normalizedBaseUrl;
    final apiBase = base.endsWith('/api/v1') ? base : '$base/api/v1';
    final safePath = path.startsWith('/') ? path.substring(1) : path;

    final uri = Uri.parse('$apiBase/$safePath');

    if (queryParameters == null || queryParameters.isEmpty) {
      return uri;
    }

    final qp = <String, String>{};
    queryParameters.forEach((key, value) {
      if (value == null) return;
      if (value.trim().isEmpty) return;
      qp[key] = value;
    });

    return uri.replace(queryParameters: qp);
  }

  /// Realiza una petición GET y retorna una [ApiResponse] con datos dinámicos.
  Future<ApiResponse<dynamic>> getRaw(
    String path, {
    Map<String, String?>? queryParameters,
    Map<String, String>? headers,
  }) {
    return _send(
      'GET',
      path,
      queryParameters: queryParameters,
      headers: headers,
    );
  }

  /// Realiza una petición POST con cuerpo JSON y retorna una [ApiResponse].
  Future<ApiResponse<dynamic>> postRaw(
    String path, {
    Object? body,
    Map<String, String?>? queryParameters,
    Map<String, String>? headers,
  }) {
    return _send(
      'POST',
      path,
      body: body,
      queryParameters: queryParameters,
      headers: headers,
    );
  }

  /// Realiza una petición POST multipart (para subida de archivos y campos de formulario).
  ///
  /// [fields] son los campos de texto, [files] los archivos adjuntos. Ambos pueden ser
  /// nulos o vacíos.
  Future<ApiResponse<dynamic>> postMultipartRaw(
    String path, {
    Map<String, String>? fields,
    List<http.MultipartFile>? files,
    Map<String, String?>? queryParameters,
    Map<String, String>? headers,
  }) async {
    final uri = buildUri(path, queryParameters: queryParameters);
    final request = http.MultipartRequest('POST', uri);
    request.headers.addAll({
      'Accept': 'application/json',
      ...?headers,
    });
    if (fields != null && fields.isNotEmpty) {
      request.fields.addAll(fields);
    }
    if (files != null && files.isNotEmpty) {
      request.files.addAll(files);
    }

    http.StreamedResponse streamed;
    try {
      streamed = await _client.send(request);
    } catch (e) {
      throw ApiException(statusCode: 0, message: 'Error de red: $e');
    }

    final response = await http.Response.fromStream(streamed);
    return _wrapResponse(response);
  }

  /// Realiza una petición PUT con cuerpo JSON y retorna una [ApiResponse].
  Future<ApiResponse<dynamic>> putRaw(
    String path, {
    Object? body,
    Map<String, String?>? queryParameters,
    Map<String, String>? headers,
  }) {
    return _send(
      'PUT',
      path,
      body: body,
      queryParameters: queryParameters,
      headers: headers,
    );
  }

  /// Realiza una petición PATCH con cuerpo JSON y retorna una [ApiResponse].
  Future<ApiResponse<dynamic>> patchRaw(
    String path, {
    Object? body,
    Map<String, String?>? queryParameters,
    Map<String, String>? headers,
  }) {
    return _send(
      'PATCH',
      path,
      body: body,
      queryParameters: queryParameters,
      headers: headers,
    );
  }

  /// Realiza una petición DELETE con cuerpo JSON opcional y retorna una [ApiResponse].
  Future<ApiResponse<dynamic>> deleteRaw(
    String path, {
    Object? body,
    Map<String, String?>? queryParameters,
    Map<String, String>? headers,
  }) {
    return _send(
      'DELETE',
      path,
      body: body,
      queryParameters: queryParameters,
      headers: headers,
    );
  }

  /// Método interno para enviar peticiones HTTP genéricas.
  ///
  /// Construye la URI, combina los headers, serializa el cuerpo a JSON
  /// (excepto en GET) y maneja errores de red. Luego pasa la respuesta a
  /// [_wrapResponse] para su procesamiento.
  Future<ApiResponse<dynamic>> _send(
    String method,
    String path, {
    Object? body,
    Map<String, String?>? queryParameters,
    Map<String, String>? headers,
  }) async {
    final uri = buildUri(path, queryParameters: queryParameters);

    final mergedHeaders = <String, String>{
      'Accept': 'application/json',
      ...?headers,
    };

    http.Response response;
    try {
      switch (method) {
        case 'GET':
          response = await _client.get(uri, headers: mergedHeaders);
          break;
        case 'POST':
          response = await _client.post(
            uri,
            headers: {...mergedHeaders, 'Content-Type': 'application/json'},
            body: body == null ? null : jsonEncode(body),
          );
          break;
        case 'PUT':
          response = await _client.put(
            uri,
            headers: {...mergedHeaders, 'Content-Type': 'application/json'},
            body: body == null ? null : jsonEncode(body),
          );
          break;
        case 'PATCH':
          response = await _client.patch(
            uri,
            headers: {...mergedHeaders, 'Content-Type': 'application/json'},
            body: body == null ? null : jsonEncode(body),
          );
          break;
        case 'DELETE':
          response = await _client.delete(
            uri,
            headers: {...mergedHeaders, 'Content-Type': 'application/json'},
            body: body == null ? null : jsonEncode(body),
          );
          break;
        default:
          throw ApiException(
            statusCode: 0,
            message: 'Método HTTP inválido: $method',
          );
      }
    } catch (e) {
      throw ApiException(statusCode: 0, message: 'Error de red: $e');
    }

    return _wrapResponse(response);
  }

  /// Procesa la respuesta HTTP cruda y la convierte en una [ApiResponse] o lanza [ApiException].
  ///
  /// Intenta decodificar el cuerpo como JSON. Si el código de estado es de error o
  /// la propiedad `ok` es `false`, construye una [ApiException] a partir del contenido.
  /// Si la respuesta es exitosa, extrae `data` y `meta` (cuando están presentes) y
  /// retorna una [ApiResponse] genérica.
  ApiResponse<dynamic> _wrapResponse(http.Response response) {
    final decoded = tryDecodeJson(response.body);

    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw _toApiException(response.statusCode, decoded, response.body);
    }

    if (decoded is Map<String, dynamic>) {
      final okValue = decoded['ok'];
      if (okValue == false) {
        throw _toApiException(response.statusCode, decoded, response.body);
      }

      final data = decoded.containsKey('data') ? decoded['data'] : decoded;
      final metaValue = decoded['meta'];
      final meta = (metaValue is Map<String, dynamic>)
          ? ApiMeta.fromJson(metaValue)
          : null;
      return ApiResponse<dynamic>(data: data, meta: meta);
    }

    return ApiResponse<dynamic>(data: decoded, meta: null);
  }

  /// Intenta decodificar un cuerpo de respuesta como JSON.
  ///
  /// Si el string está vacío o no es JSON válido, retorna `null` o el string original
  /// respectivamente.
  static Object? tryDecodeJson(String body) {
    if (body.trim().isEmpty) return null;
    try {
      return jsonDecode(body);
    } catch (_) {
      return body;
    }
  }

  /// Construye una [ApiException] a partir del código de estado, el cuerpo decodificado
  /// y el cuerpo crudo.
  ///
  /// Si el JSON contiene una clave `error` con un mapa, extrae `message` y `details`.
  /// De lo contrario, busca un campo `message` o usa un mensaje genérico.
  static ApiException _toApiException(
    int statusCode,
    Object? decoded,
    String rawBody,
  ) {
    if (decoded is Map<String, dynamic>) {
      final error = decoded['error'];
      if (error is Map<String, dynamic>) {
        return ApiException(
          statusCode: statusCode,
          message: (error['message']?.toString()) ?? 'Error HTTP $statusCode',
          details: error['details'],
          rawBody: decoded,
        );
      }

      if (decoded['message'] != null) {
        return ApiException(
          statusCode: statusCode,
          message: decoded['message'].toString(),
          rawBody: decoded,
        );
      }
    }

    return ApiException(
      statusCode: statusCode,
      message: 'HTTP $statusCode',
      rawBody: decoded ?? rawBody,
    );
  }
}