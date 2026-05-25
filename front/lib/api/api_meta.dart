/// Metadatos de paginación incluidos en las respuestas de la API.
///
/// Representa los valores `limit`, `offset` y `count` que acompañan
/// a colecciones de datos.
class ApiMeta {
  /// Número máximo de elementos por página (puede ser nulo).
  final int? limit;

  /// Desplazamiento desde el inicio de la colección (puede ser nulo).
  final int? offset;

  /// Número total de elementos disponibles (puede ser nulo).
  final int? count;

  /// Construye una instancia con valores opcionales.
  const ApiMeta({this.limit, this.offset, this.count});

  /// Convierte un valor dinámico en un entero, o `null` si la conversión no es posible.
  ///
  /// Acepta [int], [num] y [String] parseable a entero.
  static int? _intOrNull(dynamic value) {
    if (value == null) return null;
    if (value is int) return value;
    if (value is num) return value.toInt();
    if (value is String) return int.tryParse(value);
    return null;
  }

  /// Crea una instancia de [ApiMeta] desde un mapa JSON.
  ///
  /// Los valores se convierten de forma segura con [_intOrNull].
  factory ApiMeta.fromJson(Map<String, dynamic> json) {
    return ApiMeta(
      limit: _intOrNull(json['limit']),
      offset: _intOrNull(json['offset']),
      count: _intOrNull(json['count']),
    );
  }
}