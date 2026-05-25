import 'package:front/api/api_meta.dart';

/// Respuesta genérica de la API que envuelve los datos y metadatos de paginación opcionales.
///
/// `T` es el tipo de los datos contenidos.
class ApiResponse<T> {
  /// Datos devueltos por la API.
  final T data;

  /// Metadatos de paginación (puede ser nulo si la respuesta no está paginada).
  final ApiMeta? meta;

  /// Crea una [ApiResponse] con los datos requeridos y metadatos opcionales.
  const ApiResponse({required this.data, this.meta});
}