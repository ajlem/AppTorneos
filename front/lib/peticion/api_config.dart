import 'package:flutter/foundation.dart';

/// Configuración centralizada de la API.
///
/// Proporciona la URL base para las peticiones al backend,
/// detectando el entorno (web, Android emulador, etc.).
class ApiConfig {
  ApiConfig._();

  /// Obtiene la URL base de la API.
  ///
  /// Prioriza una variable de entorno `API_BASE_URL`; si no está definida,
  /// se determina automáticamente según la plataforma:
  /// - En web, usa el host y esquema actuales (con puerto 3000 y prefijo `/api/v1`).
  /// - En Android (emulador) usa `http://10.0.2.2:3000/api/v1`,
  ///   que mapea al localhost de la máquina anfitriona.
  /// - En otras plataformas, usa `http://127.0.0.1:3000/api/v1`.
  static String get baseUrl {
    const override = String.fromEnvironment('API_BASE_URL');
    if (override.isNotEmpty) {
      return override;
    }

    if (kIsWeb) {
      final host = Uri.base.host;
      final scheme = Uri.base.scheme.isEmpty ? 'http' : Uri.base.scheme;
      if (host.isEmpty) {
        return 'http://127.0.0.1:3000/api/v1';
      }
      return '$scheme://$host:3000/api/v1';
    }
    // Android emulador usa 10.0.2.2, otros usan localhost
    return _isAndroid() ? 'http://10.0.2.2:3000/api/v1' : 'http://127.0.0.1:3000/api/v1';
  }

  /// Verifica si la plataforma de ejecución es Android.
  ///
  /// Utiliza [defaultTargetPlatform] de Flutter; si la comprobación falla,
  /// retorna false (por ejemplo, en tests unitarios sin inicialización de Flutter).
  static bool _isAndroid() {
    try {
      return defaultTargetPlatform == TargetPlatform.android;
    } catch (_) {
      return false;
    }
  }
}