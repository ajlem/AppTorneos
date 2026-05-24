import 'dart:convert';
import 'package:shared_preferences/shared_preferences.dart';

/// Almacenamiento local del token JWT y datos básicos del usuario.
///
/// Utiliza [SharedPreferences] para persistir el token y un mapa con información
/// del usuario (obtenido del payload del JWT o de la respuesta de login).
class JwtStorage {
  /// Clave utilizada para guardar/leer el token JWT.
  static const _tokenKey = 'jwt_token';
  /// Clave utilizada para guardar/leer los datos del usuario en formato JSON.
  static const _userKey = 'jwt_user';

  /// Guarda el token JWT en las preferencias.
  ///
  /// [token] es el string del JWT recibido del backend.
  static Future<void> saveToken(String token) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_tokenKey, token);
  }

  /// Recupera el token JWT almacenado, o `null` si no existe.
  static Future<String?> getToken() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString(_tokenKey);
  }

  /// Elimina el token JWT y los datos del usuario de las preferencias.
  /// Se utiliza al cerrar sesión.
  static Future<void> deleteToken() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_tokenKey);
    await prefs.remove(_userKey);
  }

  /// Guarda los datos del usuario como un mapa serializado en JSON.
  ///
  /// [user] debe ser un [Map] con claves de tipo [String] (ej. `id`, `name`, `role`).
  static Future<void> saveUser(Map<String, dynamic> user) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_userKey, jsonEncode(user));
  }

  /// Recupera los datos del usuario almacenados, o `null` si no existen.
  ///
  /// Devuelve un [Map<String, dynamic>] con la información guardada.
  static Future<Map<String, dynamic>?> getUser() async {
    final prefs = await SharedPreferences.getInstance();
    final userStr = prefs.getString(_userKey);
    if (userStr == null) return null;
    return jsonDecode(userStr) as Map<String, dynamic>;
  }
}