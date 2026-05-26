import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Controlador del tema visual de la aplicación.
///
/// Permite alternar entre modo claro y oscuro, persistiendo la preferencia
/// mediante [SharedPreferences] y notificando a los widgets a través de un [ValueNotifier].
class ThemeState {
  /// Valor notificador que almacena el modo de tema actual.
  /// Por defecto sigue la configuración del sistema ([ThemeMode.system]).
  static final ValueNotifier<ThemeMode> themeMode = ValueNotifier(ThemeMode.system);

  /// Clave para guardar/leer la preferencia de tema en SharedPreferences.
  static const String _themeKey = 'app_theme_mode';

  static bool _isToggling = false;

  /// Carga el tema persistido desde las preferencias.
  ///
  /// Se ejecuta al iniciar la app. Si no hay valor guardado se mantiene [ThemeMode.system].
  static Future<void> loadTheme() async {
    final prefs = await SharedPreferences.getInstance();
    final isDark = prefs.getBool(_themeKey);
    if (isDark != null) {
      themeMode.value = isDark ? ThemeMode.dark : ThemeMode.light;
    }
  }

  /// Alterna el tema entre claro y oscuro y persiste la selección.
  ///
  /// Si el modo actual es oscuro, cambia a claro y viceversa.
  /// La preferencia se guarda en [SharedPreferences] para la siguiente ejecución.
  static Future<void> toggleTheme() async {
    if (_isToggling) return;
    _isToggling = true;

    final prefs = await SharedPreferences.getInstance();
    try {
      final isCurrentlyDark = switch (themeMode.value) {
        ThemeMode.dark => true,
        ThemeMode.light => false,
        ThemeMode.system =>
          SchedulerBinding.instance.platformDispatcher.platformBrightness == Brightness.dark,
      };

      final nextMode = isCurrentlyDark ? ThemeMode.light : ThemeMode.dark;
      themeMode.value = nextMode;
      await prefs.setBool(_themeKey, nextMode == ThemeMode.dark);
    } finally {
      _isToggling = false;
    }
  }
}