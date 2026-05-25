import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:front/peticion/api_config.dart';

/// Cliente HTTP para la autenticación de usuarios.
///
/// Permite registrar nuevos usuarios e iniciar sesión,
/// comunicándose con los endpoints `/usuarios/register` y `/usuarios/login`.
class AuthApi {
  final String baseUrl;
  final http.Client _client;

  /// Crea una instancia de [AuthApi].
  ///
  /// Si no se proporciona [baseUrl], se usa [ApiConfig.baseUrl].
  /// Si no se proporciona [client], se utiliza un [http.Client] nuevo.
  AuthApi({
    String? baseUrl,
    http.Client? client,
  })  : baseUrl = baseUrl ?? ApiConfig.baseUrl,
        _client = client ?? http.Client();

  /// Construye una [Uri] completa a partir de un [path] relativo.
  ///
  /// Elimina un `/` inicial si existe para evitar doble barra.
  Uri _buildUri(String path) {
    final safePath = path.startsWith('/') ? path.substring(1) : path;
    return Uri.parse('$baseUrl/$safePath');
  }

  /// Registra un nuevo usuario con los campos requeridos.
  ///
  /// Lanza una excepción si el código de estado no es 2xx.
  /// Retorna el mapa decodificado de la respuesta JSON.
  Future<Map<String, dynamic>> register({
    required String correo,
    required String nombreUsuario,
    required String password,
  }) async {
    final uri = _buildUri('usuarios/register');
    final response = await _client.post(
      uri,
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({
        'correo': correo,
        'nombre_usuario': nombreUsuario,
        'password': password,
      }),
    );
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception('HTTP ${response.statusCode}: ${response.body}');
    }
    final decoded = jsonDecode(response.body);
    return decoded;
  }

  /// Inicia sesión con correo y contraseña.
  ///
  /// Lanza una excepción si la respuesta no es exitosa.
  /// Retorna el mapa con los datos del usuario y token.
  Future<Map<String, dynamic>> login({
    required String correo,
    required String password,
  }) async {
    final uri = _buildUri('usuarios/login');
    final response = await _client.post(
      uri,
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({
        'correo': correo,
        'password': password,
      }),
    );
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception('HTTP ${response.statusCode}: ${response.body}');
    }
    final decoded = jsonDecode(response.body);
    return decoded;
  }
}