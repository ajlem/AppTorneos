import 'package:front/api/app_torneos_api_client.dart';

/// API para gestionar invitaciones (pendientes, aceptar, rechazar).
class InvitacionesApi {
  final AppTorneosApiClient _api;

  /// Crea una instancia de [InvitacionesApi] con la URL base.
  InvitacionesApi({required String baseUrl}) : _api = AppTorneosApiClient(baseUrl: baseUrl);

  /// Obtiene las invitaciones pendientes de un usuario.
  ///
  /// Retorna una lista de mapas con la información de cada invitación.
  Future<List<Map<String, dynamic>>> getInvitacionesPendientes(int idUsuario) async {
    final res = await _api.getRaw('/invitaciones/pendientes/$idUsuario');
    final data = res.data;
    if (data is List) {
      return data.whereType<Map<String, dynamic>>().toList();
    }
    return [];
  }

  /// Acepta una invitación por su ID.
  ///
  /// Retorna `true` si la petición no generó error.
  Future<bool> aceptarInvitacion(int idInvitacion) async {
    final res = await _api.postRaw('/invitaciones/$idInvitacion/aceptar');
    return res.data != null;
  }

  /// Rechaza una invitación por su ID.
  ///
  /// Retorna `true` si la petición no generó error.
  Future<bool> rechazarInvitacion(int idInvitacion) async {
    final res = await _api.postRaw('/invitaciones/$idInvitacion/rechazar');
    return res.data != null;
  }
}