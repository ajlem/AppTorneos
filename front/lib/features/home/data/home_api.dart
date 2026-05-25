import 'package:front/api/app_torneos_api_client.dart';
import 'package:front/features/categorias/domain/categoria.dart';
import 'package:front/features/torneos/domain/torneo.dart';

/// Modelo que agrupa los datos de la pantalla principal (hero, estadísticas, categorías y torneos).
class HomeOverview {
  /// Sección principal (hero) con título y subtítulo.
  final HomeHero hero;

  /// Estadísticas resumidas (categorías, torneos, etc.).
  final HomeStats stats;

  /// Lista de categorías destacadas.
  final List<Categoria> categorias;

  /// Lista de torneos destacados.
  final List<Torneo> torneos;

  /// Crea un [HomeOverview] con todos los campos requeridos.
  const HomeOverview({
    required this.hero,
    required this.stats,
    required this.categorias,
    required this.torneos,
  });

  /// Construye una instancia desde un mapa JSON.
  factory HomeOverview.fromJson(Map<String, dynamic> json) {
    final heroJson = (json['hero'] as Map?)?.cast<String, dynamic>() ?? const <String, dynamic>{};
    final statsJson = (json['stats'] as Map?)?.cast<String, dynamic>() ?? const <String, dynamic>{};

    return HomeOverview(
      hero: HomeHero.fromJson(heroJson),
      stats: HomeStats.fromJson(statsJson),
      categorias: (json['categorias'] as List<dynamic>? ?? const <dynamic>[])
          .whereType<Map>()
          .map((item) => Categoria.fromJson(Map<String, dynamic>.from(item)))
          .toList(growable: false),
      torneos: (json['torneos'] as List<dynamic>? ?? const <dynamic>[])
          .whereType<Map>()
          .map((item) => Torneo.fromJson(Map<String, dynamic>.from(item)))
          .toList(growable: false),
    );
  }
}

/// Sección principal de la pantalla de inicio con título y subtítulo.
class HomeHero {
  /// Título principal.
  final String title;

  /// Subtítulo o descripción.
  final String subtitle;

  /// Crea un [HomeHero] con título y subtítulo obligatorios.
  const HomeHero({required this.title, required this.subtitle});

  /// Construye desde JSON, con valores por defecto si están vacíos.
  factory HomeHero.fromJson(Map<String, dynamic> json) {
    return HomeHero(
      title: (json['title'] as String?)?.trim().isNotEmpty == true
          ? json['title'] as String
          : 'Ready for the next challenge?',
      subtitle: (json['subtitle'] as String?)?.trim().isNotEmpty == true
          ? json['subtitle'] as String
          : 'Explora categorías y torneos para entrar en el siguiente reto.',
    );
  }
}

/// Estadísticas resumidas para la pantalla de inicio.
class HomeStats {
  /// Total de categorías.
  final int totalCategorias;

  /// Torneos abiertos.
  final int torneosAbiertos;

  /// Torneos actualmente en curso.
  final int torneosEnCurso;

  /// Total de participaciones registradas.
  final int participacionesTotales;

  /// Crea una instancia con todas las estadísticas requeridas.
  const HomeStats({
    required this.totalCategorias,
    required this.torneosAbiertos,
    required this.torneosEnCurso,
    required this.participacionesTotales,
  });

  /// Construye desde JSON, convirtiendo valores numéricos de forma segura.
  factory HomeStats.fromJson(Map<String, dynamic> json) {
    int readInt(String key) {
      final value = json[key];
      if (value is int) return value;
      if (value is num) return value.toInt();
      if (value is String) return int.tryParse(value) ?? 0;
      return 0;
    }

    return HomeStats(
      totalCategorias: readInt('totalCategorias'),
      torneosAbiertos: readInt('torneosAbiertos'),
      torneosEnCurso: readInt('torneosEnCurso'),
      participacionesTotales: readInt('participacionesTotales'),
    );
  }
}

/// API para obtener los datos de la pantalla de inicio.
class HomeApi {
  final AppTorneosApiClient _client;

  /// Crea una instancia de [HomeApi] con la URL base.
  HomeApi({required String baseUrl}) : _client = AppTorneosApiClient(baseUrl: baseUrl);

  /// Obtiene el resumen de la pantalla principal.
  ///
  /// [categoriasLimit] y [torneosLimit] controlan cuántos elementos de cada tipo se devuelven.
  /// Retorna un [HomeOverview] con los datos combinados.
  Future<HomeOverview> getHomeOverview({
    int categoriasLimit = 6,
    int torneosLimit = 5,
  }) async {
    final res = await _client.getRaw(
      '/home',
      queryParameters: {
        'categoriasLimit': categoriasLimit.toString(),
        'torneosLimit': torneosLimit.toString(),
      },
    );

    if (res.data is! Map) {
      throw const FormatException('Respuesta inesperada en home');
    }

    return HomeOverview.fromJson(Map<String, dynamic>.from(res.data as Map));
  }
}