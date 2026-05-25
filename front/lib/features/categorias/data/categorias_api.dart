import 'package:front/api/api_response.dart';
import 'package:front/api/app_torneos_api_client.dart';
import 'package:front/features/categorias/domain/categoria.dart';
import 'package:front/features/tipos_torneo/domain/tipo_torneo.dart';
import 'package:http/http.dart' as http;
import 'package:http_parser/http_parser.dart';

/// API para gestionar categorías y sus tipos de torneo asociados.
class CategoriasApi {
  final AppTorneosApiClient _client;

  /// URL base del backend, almacenada para referencia.
  final String baseUrl;

  /// Crea una instancia de [CategoriasApi] con la URL base y un cliente HTTP por defecto.
  CategoriasApi({required this.baseUrl})
      : _client = AppTorneosApiClient(baseUrl: baseUrl);

  /// Lista las categorías con paginación opcional.
  ///
  /// [limit] y [offset] controlan la cantidad de resultados.
  /// Retorna una [ApiResponse] con la lista de [Categoria].
  Future<ApiResponse<List<Categoria>>> listCategorias({
    int? limit,
    int? offset,
  }) async {
    final res = await _client.getRaw(
      '/categorias',
      queryParameters: {
        if (limit != null) 'limit': '$limit',
        if (offset != null) 'offset': '$offset',
      },
    );

    final data = (res.data as List<dynamic>)
        .map((e) => Categoria.fromJson(e as Map<String, dynamic>))
        .toList();

    return ApiResponse(data: data, meta: res.meta);
  }

  /// Crea una nueva categoría, incluyendo la subida opcional de un icono.
  ///
  /// Si [payload.iconoBytes] no es nulo, se usa una petición multipart para enviar el archivo.
  /// En caso contrario, se envía un POST JSON normal.
  /// Retorna la [Categoria] creada.
  Future<Categoria> createCategoria(CategoriaCreate payload) async {
    final res = payload.iconoBytes == null
        ? await _client.postRaw('/categorias', body: payload.toFields())
        : await _client.postMultipartRaw(
            '/categorias',
            fields: payload.toFields(),
            files: [
              http.MultipartFile.fromBytes(
                'icono',
                payload.iconoBytes!,
                filename: payload.iconoNombre ?? 'icono.jpg',
                contentType: _guessImageMediaType(payload.iconoNombre),
              ),
            ],
          );
    return Categoria.fromJson(res.data as Map<String, dynamic>);
  }

  /// Intenta adivinar el tipo MIME de una imagen a partir del nombre del archivo.
  ///
  /// Reconoce extensiones comunes: .png, .webp, .gif, .jpg/.jpeg.
  /// Si no se reconoce, usa `application/octet-stream`.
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

  /// Obtiene los tipos de torneo asociados a una categoría.
  ///
  /// [idCategoria] identifica la categoría.
  /// Retorna una lista de [TipoTorneo].
  Future<List<TipoTorneo>> listTiposTorneoByCategoria(int idCategoria) async {
    final res = await _client.getRaw('/categorias/$idCategoria/tipos-torneo');
    return (res.data as List<dynamic>)
        .map((e) => TipoTorneo.fromJson(e as Map<String, dynamic>))
        .toList();
  }
}