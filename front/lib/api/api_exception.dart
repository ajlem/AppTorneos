/// Excepción personalizada que representa un error de la API.
///
/// Incluye el código de estado HTTP, un mensaje descriptivo, detalles opcionales
/// y el cuerpo crudo de la respuesta para depuración.
class ApiException implements Exception {
  /// Código de estado HTTP de la respuesta (0 para errores de red).
  final int statusCode;

  /// Mensaje descriptivo del error.
  final String message;

  /// Detalles adicionales sobre el error (por ejemplo, errores de validación).
  final Object? details;

  /// Cuerpo crudo de la respuesta del servidor, útil para depuración.
  final Object? rawBody;

  /// Crea una [ApiException] con los campos requeridos.
  ///
  /// [statusCode] y [message] son obligatorios. [details] y [rawBody] son opcionales.
  const ApiException({
    required this.statusCode,
    required this.message,
    this.details,
    this.rawBody,
  });

  /// Representación legible de la excepción.
  ///
  /// Formato: `ApiException(statusCode): mensaje` y si hay [details] se añade
  /// al final.
  @override
  String toString() {
    final base = 'ApiException($statusCode): $message';
    if (details == null) return base;
    return '$base (details: $details)';
  }
}