import 'package:flutter/foundation.dart';

/// Gestión simple del estado de autenticación.
///
/// Expone un [ValueNotifier] global que indica si el usuario ha iniciado sesión.
/// Otros widgets pueden escuchar los cambios para reaccionar a login/logout.
class AuthState {
  /// Constructor privado para evitar instanciación.
  AuthState._();

  /// Notificador reactivo del estado de autenticación.
  /// `true` cuando el usuario está autenticado, `false` en caso contrario.
  static final ValueNotifier<bool> isLoggedIn = ValueNotifier<bool>(false);
}