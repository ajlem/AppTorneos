import 'package:flutter/material.dart';
import 'package:front/api/app_torneos_api_client.dart';
import 'package:front/state/jwt_storage.dart';

class GestionArbitrosTorneoScreen extends StatefulWidget {
  final String torneoNombre;
  final int torneoId;

  const GestionArbitrosTorneoScreen({
    Key? key,
    required this.torneoNombre,
    required this.torneoId,
  }) : super(key: key);

  @override
  State<GestionArbitrosTorneoScreen> createState() =>
      _GestionArbitrosTorneoScreenState();
}

class _GestionArbitrosTorneoScreenState
    extends State<GestionArbitrosTorneoScreen> {
  final TextEditingController _arbitroController = TextEditingController();
  bool _loading = false; // para la invitación
  List<Map<String, dynamic>> _arbitros = [];
  bool _cargandoArbitros = true;
  String? _errorArbitros;

  @override
  void initState() {
    super.initState();
    _cargarArbitros();
  }

  Future<void> _cargarArbitros() async {
    setState(() {
      _cargandoArbitros = true;
      _errorArbitros = null;
    });
    try {
      const baseUrl = 'http://127.0.0.1:3000/api/v1';
      final apiClient = AppTorneosApiClient(baseUrl: baseUrl);
      final response = await apiClient.getRaw(
        '/torneos/${widget.torneoId}/arbitros',
      );
      final data = response.data;
      if (data is List) {
        setState(() {
          _arbitros = List<Map<String, dynamic>>.from(data);
        });
      } else {
        throw Exception('Formato de respuesta inesperado');
      }
    } catch (e) {
      setState(() => _errorArbitros = 'No se pudieron cargar los árbitros');
      debugPrint('Error cargando árbitros: $e');
    } finally {
      setState(() => _cargandoArbitros = false);
    }
  }

  Future<void> _invitarArbitro(BuildContext context) async {
    final input = _arbitroController.text.trim();
    if (input.isEmpty) return;
    setState(() => _loading = true);
    try {
      const baseUrl = 'http://127.0.0.1:3000/api/v1';
      final apiClient = AppTorneosApiClient(baseUrl: baseUrl);

      final isEmail = input.contains('@');
      final queryParams = isEmail ? {'email': input} : {'username': input};
      final res = await apiClient.getRaw(
        '/usuarios',
        queryParameters: queryParams,
      );
      final data = res.data;
      if (data is! List || data.isEmpty) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Usuario no encontrado.')),
        );
        setState(() => _loading = false);
        return;
      }
      final idUsuarioInvitado =
          int.tryParse(data[0]['id_usuario'].toString());
      if (idUsuarioInvitado == null) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('ID de usuario inválido.')),
        );
        setState(() => _loading = false);
        return;
      }

      final userMap = await JwtStorage.getUser();
      int? idUsuarioInvitador;
      if (userMap != null && userMap['id_usuario'] != null) {
        final rawId = userMap['id_usuario'];
        if (rawId is int) {
          idUsuarioInvitador = rawId;
        } else if (rawId is String) {
          idUsuarioInvitador = int.tryParse(rawId);
        }
      }
      if (idUsuarioInvitador == null) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('No se pudo obtener tu usuario.')),
        );
        setState(() => _loading = false);
        return;
      }

      await apiClient.postRaw(
        '/invitaciones/arbitro',
        body: {
          'id_torneo': widget.torneoId,
          'id_usuario_invitado': idUsuarioInvitado,
          'id_usuario_invitador': idUsuarioInvitador,
        },
      );

      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Invitación enviada correctamente.')),
      );
      _arbitroController.clear();
      await _cargarArbitros(); // refrescar la lista de árbitros
    } catch (e) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Error al invitar árbitro: $e')),
      );
    } finally {
      setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Gestión de árbitros'),
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              widget.torneoNombre,
              style: Theme.of(context).textTheme.headlineSmall,
            ),
            const SizedBox(height: 24),
            const Text(
              'Árbitros actuales:',
              style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16),
            ),
            const SizedBox(height: 12),
            // --- Sección de la lista de árbitros ---
            if (_cargandoArbitros)
              const Center(child: CircularProgressIndicator())
            else if (_errorArbitros != null)
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: Colors.red.shade50,
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Row(
                  children: [
                    Icon(Icons.error_outline, color: Colors.red.shade700),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        _errorArbitros!,
                        style: TextStyle(color: Colors.red.shade700),
                      ),
                    ),
                    TextButton(
                      onPressed: _cargarArbitros,
                      child: const Text('Reintentar'),
                    ),
                  ],
                ),
              )
            else if (_arbitros.isEmpty)
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(24),
                decoration: BoxDecoration(
                  color: Colors.grey.shade100,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: Colors.grey.shade300),
                ),
                child: Column(
                  children: [
                    Icon(Icons.person_off,
                        size: 48, color: Colors.grey.shade500),
                    const SizedBox(height: 12),
                    const Text(
                      'No hay árbitros asignados todavía.',
                      style: TextStyle(color: Colors.grey, fontSize: 14),
                    ),
                    const SizedBox(height: 4),
                    const Text(
                      'Invita a alguien usando el formulario inferior.',
                      style: TextStyle(color: Colors.grey, fontSize: 12),
                    ),
                  ],
                ),
              )
            else
              Card(
                elevation: 2,
                shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12)),
                child: ListView.separated(
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  itemCount: _arbitros.length,
                  separatorBuilder: (_, __) => const Divider(height: 1),
                  itemBuilder: (context, index) {
                    final arbitro = _arbitros[index];
                    final nombreCompleto =
                        '${arbitro['nombre'] ?? ''} ${arbitro['apellidos'] ?? ''}'
                            .trim();
                    final usuario = arbitro['nombre_usuario'] ?? '';
                    final fotoUrl = arbitro['fotoperfil'] as String?;
                    final correo = arbitro['correo'] ?? '';

                    return ListTile(
                      leading: CircleAvatar(
                        radius: 24,
                        backgroundImage:
                            (fotoUrl != null && fotoUrl.isNotEmpty)
                                ? NetworkImage(fotoUrl)
                                : null,
                        child: (fotoUrl == null || fotoUrl.isEmpty)
                            ? Text(
                                (nombreCompleto.isNotEmpty
                                        ? nombreCompleto[0]
                                        : (usuario.isNotEmpty ? usuario[0] : '?'))
                                    .toUpperCase(),
                                style:
                                    const TextStyle(fontWeight: FontWeight.bold),
                              )
                            : null,
                      ),
                      title: Text(
                        nombreCompleto.isNotEmpty ? nombreCompleto : usuario,
                        style: const TextStyle(fontWeight: FontWeight.w600),
                      ),
                      subtitle: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          if (usuario.isNotEmpty &&
                              nombreCompleto != usuario)
                            Text(
                              '@$usuario',
                              style: TextStyle(
                                  color: Colors.grey.shade600, fontSize: 13),
                            ),
                          if (correo.isNotEmpty)
                            Text(
                              correo,
                              style: TextStyle(
                                  color: Colors.grey.shade500, fontSize: 12),
                            ),
                        ],
                      ),
                      trailing: IconButton(
                        icon: const Icon(Icons.more_vert),
                        onPressed: () {
                          // Aquí podrías añadir acciones como eliminar árbitro
                        },
                      ),
                    );
                  },
                ),
              ),
            const SizedBox(height: 32),
            // --- Sección de invitación ---
            const Text(
              'Invitar árbitro',
              style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16),
            ),
            const SizedBox(height: 8),
            Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _arbitroController,
                    decoration: const InputDecoration(
                      labelText: 'Email o nombre de usuario',
                      border: OutlineInputBorder(),
                    ),
                    enabled: !_loading,
                  ),
                ),
                const SizedBox(width: 12),
                ElevatedButton(
                  onPressed: _loading ? null : () => _invitarArbitro(context),
                  child: _loading
                      ? const SizedBox(
                          width: 20,
                          height: 20,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Text('Invitar árbitro'),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}