import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:front/screens/main_shell/main_shell.dart';
import 'package:front/state/theme_state.dart';

/// Punto de entrada de la aplicación Flutter.
/// Configura los temas claro y oscuro, carga el tema guardado y lanza el widget principal.

/// Inicializa la aplicación: asegura los bindings de Flutter, carga el tema
/// persistido y ejecuta [MyApp].
void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await ThemeState.loadTheme();
  runApp(const MyApp());
}

/// Widget raíz de la aplicación "Torneando".
///
/// Escucha el estado global del tema a través de [ThemeState] y construye
/// una [MaterialApp] con los temas claro y oscuro definidos manualmente.
class MyApp extends StatelessWidget {
  const MyApp({super.key});

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<ThemeMode>(
      valueListenable: ThemeState.themeMode,
      builder: (context, themeMode, _) {
        return MaterialApp(
          title: 'Torneando',
          themeMode: themeMode,
          themeAnimationDuration: const Duration(milliseconds: 280),
          themeAnimationCurve: Curves.easeInOutCubic,
          theme: _buildLightTheme(),
          darkTheme: _buildDarkTheme(),
          home: const MainShell(),
        );
      },
    );
  }

  /// Construye el tema claro de la aplicación.
  ///
  /// Utiliza un [ColorScheme] generado a partir de un color semilla y aplica
  /// estilos personalizados a los componentes principales.
  ThemeData _buildLightTheme() {
    final colorScheme = ColorScheme.fromSeed(
      seedColor: const Color(0xFF0F5A75),
      brightness: Brightness.light,
      surface: const Color(0xFFF8FAFC),
      onSurfaceVariant: const Color(0xFF64748B),
    );
    final baseTheme = ThemeData(
      useMaterial3: true,
      colorScheme: colorScheme,
      scaffoldBackgroundColor: const Color(0xFFF8FAFC),
      appBarTheme: const AppBarTheme(
        centerTitle: false,
        elevation: 0,
        backgroundColor: Colors.transparent,
      ),
      inputDecorationTheme: _buildInputDecorationTheme(colorScheme),
      elevatedButtonTheme: _buildElevatedButtonTheme(colorScheme),
      cardTheme: _buildCardTheme(colorScheme),
      snackBarTheme: _buildSnackBarTheme(colorScheme),
    );

    return baseTheme.copyWith(
      textTheme: GoogleFonts.interTextTheme(baseTheme.textTheme),
    );
  }

  /// Construye el tema oscuro de la aplicación.
  ///
  /// Similar al tema claro pero con [Brightness.dark] y colores adaptados,
  /// incluyendo el color del texto forzado a blanco para garantizar legibilidad.
  ThemeData _buildDarkTheme() {
    final colorScheme = ColorScheme.fromSeed(
      seedColor: const Color(0xFF4BC2D7),
      brightness: Brightness.dark,
      surface: const Color(0xFF0F172A),
      surfaceContainerHighest: const Color(0xFF1E293B),
      onSurfaceVariant: const Color(0xFF94A3B8),
    );
    final baseTheme = ThemeData(
      useMaterial3: true,
      colorScheme: colorScheme,
      scaffoldBackgroundColor: const Color(0xFF0F172A),
      appBarTheme: const AppBarTheme(
        centerTitle: false,
        elevation: 0,
        backgroundColor: Colors.transparent,
      ),
      inputDecorationTheme: _buildInputDecorationTheme(colorScheme),
      elevatedButtonTheme: _buildElevatedButtonTheme(colorScheme),
      cardTheme: _buildCardTheme(colorScheme),
      snackBarTheme: _buildSnackBarTheme(colorScheme),
    );

    return baseTheme.copyWith(
      textTheme: GoogleFonts.interTextTheme(baseTheme.textTheme).apply(
        bodyColor: Colors.white,
        displayColor: Colors.white,
      ),
    );
  }

  /// Configura el tema de los campos de entrada ([InputDecoration]).
  ///
  /// Define bordes redondeados, colores según el [colorScheme] y padding estándar.
  InputDecorationTheme _buildInputDecorationTheme(ColorScheme colorScheme) {
    return InputDecorationTheme(
      filled: true,
      fillColor: colorScheme.surfaceContainerHighest.withOpacity(0.3),
      contentPadding: const EdgeInsets.symmetric(horizontal: 20, vertical: 18),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(16),
        borderSide: BorderSide.none,
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(16),
        borderSide: BorderSide(color: colorScheme.outlineVariant.withOpacity(0.4)),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(16),
        borderSide: BorderSide(color: colorScheme.primary, width: 2),
      ),
      labelStyle: TextStyle(color: colorScheme.onSurfaceVariant),
    );
  }

  /// Configura el estilo de los botones elevados ([ElevatedButton]).
  ///
  /// Usa colores primarios, bordes redondeados y un texto seminegrita con espaciado.
  ElevatedButtonThemeData _buildElevatedButtonTheme(ColorScheme colorScheme) {
    return ElevatedButtonThemeData(
      style: ElevatedButton.styleFrom(
        elevation: 0,
        backgroundColor: colorScheme.primary,
        foregroundColor: colorScheme.onPrimary,
        padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 16),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16),
        ),
        textStyle: const TextStyle(fontWeight: FontWeight.w700, letterSpacing: 0.5),
      ),
    );
  }

  /// Configura el tema de las tarjetas ([Card]).
  ///
  /// Sin sombra, fondo translúcido y un borde sutil.
  CardThemeData _buildCardTheme(ColorScheme colorScheme) {
    return CardThemeData(
      elevation: 0,
      color: colorScheme.surfaceContainerHighest.withOpacity(0.4),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(20),
        side: BorderSide(color: colorScheme.outlineVariant.withOpacity(0.3)),
      ),
    );
  }

  /// Configura el tema de los [SnackBar].
  ///
  /// Comportamiento flotante, fondo inverso y texto en color de contraste.
  SnackBarThemeData _buildSnackBarTheme(ColorScheme colorScheme) {
    return SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      backgroundColor: colorScheme.inverseSurface,
      contentTextStyle: TextStyle(color: colorScheme.onInverseSurface),
    );
  }
}