import 'package:flutter/material.dart';
import 'package:table_calendar/table_calendar.dart';

import 'package:front/features/calendario/data/calendario_api.dart';
import 'package:front/features/calendario/domain/calendario_models.dart';
import 'package:front/features/partidos/data/partidos_api.dart';
import 'package:front/features/partidos/domain/partido.dart';
import 'package:front/features/torneos/data/torneos_api.dart';
import 'package:front/features/torneos/domain/torneo.dart';
import 'package:front/features/torneos/torneos_refresh.dart';
import 'package:front/peticion/api_config.dart';
import 'package:front/state/auth_state.dart';
import 'package:front/state/jwt_storage.dart';

String _buildPartidoTitle(List<CalendarioEquipo> equipos) {
  final nombres = equipos
      .map((e) => e.nombre.trim())
      .where((n) => n.isNotEmpty)
      .toList(growable: false);

  if (nombres.isEmpty) return 'TBD';
  if (nombres.length == 1) return nombres.first;
  if (nombres.length == 2) return '${nombres[0]} vs ${nombres[1]}';

  return nombres.join(' · ');
}

bool _isNormaModoPosiciones(String? norma) {
  final raw = (norma ?? '').trim().toLowerCase();
  if (raw.isEmpty) return false;
  return raw.contains('modo=posiciones') || RegExp(r'(^|[;,\s])pos\d+\s*=').hasMatch(raw);
}

String _prettyEstadoPartido(String value) {
  switch (value.trim().toLowerCase()) {
    case 'planificado':
      return 'Planificado';
    case 'en_curso':
    case 'en curso':
      return 'En curso';
    case 'acabado':
      return 'Acabado';
    case 'cancelado':
      return 'Cancelado';
    default:
      if (value.trim().isEmpty) return '—';
      final normalized = value.trim();
      return normalized[0].toUpperCase() + normalized.substring(1);
  }
}

class CalendarioTab extends StatefulWidget {
  const CalendarioTab({super.key});

  @override
  State<CalendarioTab> createState() => _CalendarioTabState();
}

class _CalendarioTabState extends State<CalendarioTab> {
  final CalendarioApi _api = CalendarioApi(baseUrl: ApiConfig.baseUrl);
  final PartidosApi _partidosApi = PartidosApi(baseUrl: ApiConfig.baseUrl);
  final TorneosApi _torneosApi = TorneosApi(baseUrl: ApiConfig.baseUrl);

  late final VoidCallback _authListener;
  late final VoidCallback _torneosRefreshListener;

  bool _loading = true;
  String? _error;
  int? _idUsuario;

  DateTime _focusedDay = DateTime.now();
  DateTime? _selectedDay;

  final Map<DateTime, List<CalendarioPartido>> _eventsByDay = {};
  DateTime? _loadedMonthKey;

  @override
  void initState() {
    super.initState();

    _authListener = () {
      if (!mounted) return;
      if (AuthState.isLoggedIn.value) {
        _loadInitial();
      } else {
        setState(() {
          _idUsuario = null;
          _error = null;
          _loading = false;
          _selectedDay = null;
          _eventsByDay.clear();
          _loadedMonthKey = null;
          _focusedDay = DateTime.now();
        });
      }
    };

    AuthState.isLoggedIn.addListener(_authListener);

    _torneosRefreshListener = () {
      if (!mounted || !AuthState.isLoggedIn.value) return;
      _loadedMonthKey = null;
      _loadMonth(_focusedDay);
    };
    TorneosRefresh.instance.tick.addListener(_torneosRefreshListener);

    if (AuthState.isLoggedIn.value) {
      _loadInitial();
    } else {
      _loading = false;
    }
  }

  @override
  void dispose() {
    AuthState.isLoggedIn.removeListener(_authListener);
    TorneosRefresh.instance.tick.removeListener(_torneosRefreshListener);
    super.dispose();
  }

  static DateTime _dayKey(DateTime d) => DateTime(d.year, d.month, d.day);

  static DateTime _monthKey(DateTime d) => DateTime(d.year, d.month);

  static DateTime _startOfMonth(DateTime d) => DateTime(d.year, d.month, 1);

  static DateTime _endOfMonth(DateTime d) => DateTime(d.year, d.month + 1, 0);

  static String _toYmd(DateTime d) {
    final y = d.year.toString().padLeft(4, '0');
    final m = d.month.toString().padLeft(2, '0');
    final day = d.day.toString().padLeft(2, '0');
    return '$y-$m-$day';
  }

  static ({int victoria, int empate, int derrota})? _parseNormaPuntuacion(
    String? norma,
  ) {
    final raw = (norma ?? '').trim();
    if (raw.isEmpty) return null;
    final parts = raw
        .split(RegExp(r'[^0-9]+'))
        .where((p) => p.trim().isNotEmpty)
        .map(int.tryParse)
        .whereType<int>()
        .toList(growable: false);
    if (parts.length != 3) return null;
    return (victoria: parts[0], empate: parts[1], derrota: parts[2]);
  }

  Future<void> _openEditarPartidoDialog(CalendarioPartido partido) async {
    final estados = const <String>[
      'planificado',
      'en_curso',
      'acabado',
      'cancelado',
    ];

    var selectedEstado = (partido.estado ?? 'planificado').trim();
    if (!estados.contains(selectedEstado)) {
      selectedEstado = 'planificado';
    }

    Torneo? torneo;
    String? torneosError;
    try {
      torneo = await _torneosApi.fetchTorneoById(partido.idTorneo);
    } catch (e) {
      torneosError = e.toString();
    }

    if (!mounted) {
      return;
    }

    final esPartidoMulti = partido.equipos.length > 2;
    final usarPosiciones = esPartidoMulti && _isNormaModoPosiciones(torneo?.normaPuntuacion);

    final valueControllers = <int, TextEditingController>{
      for (var i = 0; i < partido.equipos.length; i++)
        partido.equipos[i].idParticipacionEquipo: TextEditingController(
          text: usarPosiciones
              ? (i + 1).toString()
              : partido.equipos[i].puntoPartido.toString(),
        ),
    };

    final vsTitle = _buildPartidoTitle(partido.equipos);

    final local = partido.fechaHora.toLocal();
    final fechaLabel =
        '${local.day.toString().padLeft(2, '0')}/${local.month.toString().padLeft(2, '0')}/${local.year.toString().padLeft(4, '0')}';
    // Usar formato 24 horas (HH:MM) en lugar de AM/PM
    final horaLabel =
        '${local.hour.toString().padLeft(2, '0')}:${local.minute.toString().padLeft(2, '0')}';

    final arbitroLabel = (partido.arbitroNombre == null || partido.arbitroNombre!.trim().isEmpty)
        ? '—'
        : partido.arbitroNombre!.trim();
    final puedeEditarDatosPartido = partido.esOrganizador;

    // Controladores para editar fecha/hora y lugar
    final fechaEditController = TextEditingController(text: fechaLabel);
    final horaEditController = TextEditingController(text: horaLabel);
    final lugarEditController = TextEditingController(text: partido.lugar ?? '');

    final shouldSave = await showDialog<bool>(
      context: context,
      builder: (context) {
        return StatefulBuilder(
          builder: (context, setStateDialog) {
            final normaParsed = _parseNormaPuntuacion(torneo?.normaPuntuacion);
            return AlertDialog(
              title: Text(vsTitle),
              content: SingleChildScrollView(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    TextFormField(
                      controller: fechaEditController,
                      enabled: puedeEditarDatosPartido,
                      decoration: const InputDecoration(
                        labelText: 'Fecha (DD/MM/YYYY)',
                        hintText: '01/01/2026',
                      ),
                      readOnly: true,
                      onTap: puedeEditarDatosPartido
                          ? () async {
                        final picked = await showDatePicker(
                          context: context,
                          initialDate: local,
                          firstDate: DateTime(2020),
                          lastDate: DateTime(2030),
                        );
                        if (picked != null) {
                          final formatted =
                              '${picked.day.toString().padLeft(2, '0')}/${picked.month.toString().padLeft(2, '0')}/${picked.year.toString().padLeft(4, '0')}';
                          fechaEditController.text = formatted;
                        }
                      }
                          : null,
                    ),
                    const SizedBox(height: 8),
                    TextFormField(
                      controller: horaEditController,
                      enabled: puedeEditarDatosPartido,
                      decoration: const InputDecoration(
                        labelText: 'Hora (HH:MM)',
                        hintText: '14:30',
                      ),
                      readOnly: true,
                      onTap: puedeEditarDatosPartido
                          ? () async {
                        final picked = await showTimePicker(
                          context: context,
                          initialTime: TimeOfDay.fromDateTime(local),
                        );
                        if (picked != null) {
                          horaEditController.text =
                              '${picked.hour.toString().padLeft(2, '0')}:${picked.minute.toString().padLeft(2, '0')}';
                        }
                      }
                          : null,
                    ),
                    const SizedBox(height: 8),
                    TextFormField(
                      controller: lugarEditController,
                      enabled: puedeEditarDatosPartido,
                      decoration: const InputDecoration(
                        labelText: 'Lugar (opcional)',
                        hintText: 'Ej: Cancha 1',
                      ),
                    ),
                    const SizedBox(height: 12),
                    Text('Árbitro: $arbitroLabel'),
                    Text('Estado: ${_prettyEstadoPartido(selectedEstado)}'),
                    DropdownButtonFormField<String>(
                      value: selectedEstado,
                      decoration: const InputDecoration(labelText: 'Estado'),
                      items: estados
                          .map(
                            (e) => DropdownMenuItem(
                              value: e,
                              child: Text(e),
                            ),
                          )
                          .toList(growable: false),
                      onChanged: (v) {
                        if (v == null) return;
                        setStateDialog(() => selectedEstado = v);
                      },
                    ),
                    const SizedBox(height: 12),
                    Text(
                      'Marcador del partido (solo se guarda al pasar a "acabado"):',
                      style: Theme.of(context).textTheme.bodyMedium,
                    ),
                    const SizedBox(height: 4),
                    Text(
                      'La clasificación del torneo (ej. 3-1-0) se calcula automáticamente según la regla de puntuación.',
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                    const SizedBox(height: 8),
                    if (selectedEstado == 'acabado') ...[
                      ...partido.equipos.map((e) {
                      final c = valueControllers[e.idParticipacionEquipo]!;
                      return Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: TextFormField(
                          controller: c,
                          keyboardType: TextInputType.number,
                          decoration: InputDecoration(
                            labelText: e.nombre,
                            hintText: usarPosiciones ? '1' : '0',
                            helperText: usarPosiciones
                                ? 'Posición (1 = primero)'
                                : null,
                          ),
                        ),
                      );
                    }),
                    ] else ...[
                      Text(
                        selectedEstado == 'cancelado'
                            ? 'No se registran puntuaciones en partidos cancelados.'
                            : 'Las puntuaciones solo se guardan cuando el partido queda acabado.',
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                    ],
                    const SizedBox(height: 12),
                    Text(
                      'Descripción del torneo:',
                      style: Theme.of(context).textTheme.bodyMedium,
                    ),
                    const SizedBox(height: 6),
                    if (torneosError != null)
                      Text(
                        'No se pudieron cargar: $torneosError',
                        style: Theme.of(context)
                            .textTheme
                            .bodySmall
                            ?.copyWith(color: Theme.of(context).colorScheme.error),
                      )
                    else
                      Text(
                        (() {
                          final txt = torneo?.descripcion?.trim();
                          if (txt == null || txt.isEmpty) return '—';
                          return txt;
                        })(),
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                    const SizedBox(height: 12),
                    Text(
                      'Normas de la categoría:',
                      style: Theme.of(context).textTheme.bodyMedium,
                    ),
                    const SizedBox(height: 6),
                    if (torneosError != null)
                      Text(
                        'No se pudieron cargar: $torneosError',
                        style: Theme.of(context)
                            .textTheme
                            .bodySmall
                            ?.copyWith(color: Theme.of(context).colorScheme.error),
                      )
                    else ...[
                      // Normalizamos textos por si vienen null o vacíos
                      // (y para evitar non-null assertions innecesarias).
                      //
                      // Nota: no guardamos esto en state; es solo para UI.
                      Text(
                        (() {
                          final txt = torneo?.categoriaNorma?.trim();
                          if (txt == null || txt.isEmpty) return '—';
                          return txt;
                        })(),
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                      const SizedBox(height: 8),
                      Text(
                        'Regla de puntuación:',
                        style: Theme.of(context).textTheme.bodyMedium,
                      ),
                      const SizedBox(height: 6),
                      Text(
                        normaParsed == null
                            ? (() {
                                final txt = torneo?.normaPuntuacion?.trim();
                                if (txt == null || txt.isEmpty) return '—';
                                return txt;
                              })()
                            : 'Victoria ${normaParsed.victoria} · Empate ${normaParsed.empate} · Derrota ${normaParsed.derrota}',
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                    ],
                  ],
                ),
              ),
              actions: [
                TextButton(
                  onPressed: () => Navigator.of(context).pop(false),
                  child: const Text('Cancelar'),
                ),
                FilledButton(
                  onPressed: () => Navigator.of(context).pop(true),
                  child: const Text('Guardar'),
                ),
              ],
            );
          },
        );
      },
    );

    if (shouldSave != true) {
      for (final c in valueControllers.values) {
        c.dispose();
      }
      return;
    }

    final payloadItems = <PartidoPuntuacionItem>[];

    if (usarPosiciones) {
      final posicionesByParticipacion = <int, int>{};
      for (final e in partido.equipos) {
        final raw = valueControllers[e.idParticipacionEquipo]?.text ?? '';
        final posicion = int.tryParse(raw.trim());
        if (posicion == null) {
          for (final c in valueControllers.values) {
            c.dispose();
          }
          if (mounted) {
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(content: Text('Posición inválida para ${e.nombre}.')),
            );
          }
          return;
        }
        if (posicion < 1 || posicion > partido.equipos.length) {
          for (final c in valueControllers.values) {
            c.dispose();
          }
          if (mounted) {
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(
                content: Text(
                  'La posición de ${e.nombre} debe estar entre 1 y ${partido.equipos.length}.',
                ),
              ),
            );
          }
          return;
        }
        posicionesByParticipacion[e.idParticipacionEquipo] = posicion;
      }

      final posiciones = posicionesByParticipacion.values.toList(growable: false);
      if (posiciones.toSet().length != posiciones.length) {
        for (final c in valueControllers.values) {
          c.dispose();
        }
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text('No puede haber posiciones repetidas en un partido multi.'),
            ),
          );
        }
        return;
      }

      payloadItems.addAll(
        partido.equipos.map(
          (e) => PartidoPuntuacionItem(
            idParticipacionEquipo: e.idParticipacionEquipo,
            posicion: posicionesByParticipacion[e.idParticipacionEquipo],
          ),
        ),
      );
    } else {
      final scoresByParticipacion = <int, int>{
        for (final e in partido.equipos)
          e.idParticipacionEquipo: () {
            final raw = valueControllers[e.idParticipacionEquipo]?.text ?? '0';
            final punto = int.tryParse(raw.trim()) ?? 0;
            return punto < 0 ? 0 : punto;
          }(),
      };

      payloadItems.addAll(
        partido.equipos.map(
          (e) => PartidoPuntuacionItem(
            idParticipacionEquipo: e.idParticipacionEquipo,
            punto: scoresByParticipacion[e.idParticipacionEquipo] ?? 0,
          ),
        ),
      );
    }

    for (final c in valueControllers.values) {
      c.dispose();
    }

    // Construir la fecha_hora desde los campos editables
    String? fechaHoraISO;
    if (puedeEditarDatosPartido &&
      fechaEditController.text.isNotEmpty &&
      horaEditController.text.isNotEmpty) {
      try {
        // Parsear DD/MM/YYYY
        final parts = fechaEditController.text.split('/');
        final day = int.parse(parts[0]);
        final month = int.parse(parts[1]);
        final year = int.parse(parts[2]);

        // Parsear HH:MM
        final timeParts = horaEditController.text.split(':');
        final hour = int.parse(timeParts[0]);
        final minute = int.parse(timeParts[1]);

        final newDateTime = DateTime(year, month, day, hour, minute);
        fechaHoraISO = newDateTime.toUtc().toIso8601String();
      } catch (e) {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text('Fecha u hora inválida: $e')),
          );
        }
        fechaEditController.dispose();
        horaEditController.dispose();
        lugarEditController.dispose();
        return;
      }
    }

    try {
      final token = await JwtStorage.getToken();
      if (token == null) throw Exception('No hay token de autenticación');

      final update = PartidoUpdate(
        estado: selectedEstado,
        fechaHora: puedeEditarDatosPartido ? fechaHoraISO : null,
        lugar: puedeEditarDatosPartido && lugarEditController.text.trim().isNotEmpty
            ? lugarEditController.text.trim()
            : null,
      );

      await _partidosApi.updatePartido(
        partido.idPartido,
        update,
        token: token,
      );

      if (selectedEstado == 'acabado') {
        await _partidosApi.registrarPuntuacionesArbitro(
          idPartido: partido.idPartido,
          payload: RegistrarPuntuacionesPayload(
            puntuaciones: payloadItems,
            idArbitroTorneo: partido.miIdArbitroTorneo,
            acta: null,
          ),
        );
      }

      if (!mounted) return;
      _loadedMonthKey = null;
      await _loadMonth(_focusedDay);

      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Cambios guardados.')),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Error al guardar: $e')),
      );
    } finally {
      fechaEditController.dispose();
      horaEditController.dispose();
      lugarEditController.dispose();
    }
  }

  Future<void> _loadInitial() async {
    setState(() {
      _loading = true;
      _error = null;
    });

    try {
      final user = await JwtStorage.getUser();
      final idUsuarioRaw = user?['id_usuario'];
      final idUsuario = (idUsuarioRaw is int)
          ? idUsuarioRaw
          : (idUsuarioRaw is num)
              ? idUsuarioRaw.toInt()
              : (idUsuarioRaw is String)
                  ? int.tryParse(idUsuarioRaw)
                  : null;

      if (idUsuario == null || idUsuario <= 0) {
        throw Exception('No se pudo resolver id_usuario (inicia sesión).');
      }

      setState(() {
        _idUsuario = idUsuario;
        _selectedDay = _dayKey(DateTime.now());
      });

      await _loadMonth(_focusedDay);
    } catch (e) {
      setState(() {
        _error = e.toString();
      });
    } finally {
      if (mounted) {
        setState(() {
          _loading = false;
        });
      }
    }
  }

  Future<void> _loadMonth(DateTime focused) async {
    final idUsuario = _idUsuario;
    if (idUsuario == null) return;

    final monthKey = _monthKey(focused);
    if (_loadedMonthKey == monthKey && _eventsByDay.isNotEmpty) {
      return;
    }

    setState(() {
      _error = null;
    });

    try {
      final desde = _toYmd(_startOfMonth(focused));
      final hasta = _toYmd(_endOfMonth(focused));

      final res = await _api.getCalendarioUsuario(
        idUsuario,
        desde: desde,
        hasta: hasta,
        limit: 200,
        offset: 0,
      );

      final eventos = <DateTime, List<CalendarioPartido>>{};
      for (final partido in res.data.partidos) {
        final key = _dayKey(partido.fechaHora.toLocal());
        (eventos[key] ??= <CalendarioPartido>[]).add(partido);
      }

      // Ordena por hora dentro del día
      for (final entry in eventos.entries) {
        entry.value.sort((a, b) => a.fechaHora.compareTo(b.fechaHora));
      }

      if (!mounted) return;
      setState(() {
        _eventsByDay
          ..clear()
          ..addAll(eventos);
        _loadedMonthKey = monthKey;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.toString();
      });
    }
  }

  List<CalendarioPartido> _eventsForDay(DateTime day) {
    return _eventsByDay[_dayKey(day)] ?? const <CalendarioPartido>[];
  }

  Future<void> _showPartidosDiaDialog(
    BuildContext context, {
    required DateTime day,
    required List<CalendarioPartido> partidos,
  }) async {
    final d = _dayKey(day);
    final title = '${d.day.toString().padLeft(2, '0')}/${d.month.toString().padLeft(2, '0')}/${d.year.toString().padLeft(4, '0')}';

    await showDialog<void>(
      context: context,
      builder: (ctx) {
        return AlertDialog(
          title: Text('Partidos · $title'),
          content: SizedBox(
            width: double.maxFinite,
            child: partidos.isEmpty
                ? const Text('Sin partidos para este día.')
                : ListView(
                    shrinkWrap: true,
                    children: partidos
                        .map(
                          (p) => _PartidoItem(
                            partido: p,
                            onEditar: (p.esArbitro || p.esOrganizador)
                                ? () => _openEditarPartidoDialog(p)
                                : null,
                          ),
                        )
                        .toList(growable: false),
                  ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(ctx).pop(),
              child: const Text('Cerrar'),
            ),
          ],
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    if (!AuthState.isLoggedIn.value) {
      return const Center(
        child: Padding(
          padding: EdgeInsets.all(16),
          child: Text(
            'Inicia sesión para ver tu calendario.',
            textAlign: TextAlign.center,
          ),
        ),
      );
    }

    if (_loading) {
      return const Center(child: CircularProgressIndicator());
    }

    if (_error != null) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                'Error: $_error',
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 12),
              ElevatedButton(
                onPressed: _loadInitial,
                child: const Text('Reintentar'),
              ),
            ],
          ),
        ),
      );
    }

    return RefreshIndicator(
      onRefresh: () async {
        _loadedMonthKey = null;
        await _loadMonth(_focusedDay);
      },
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text(
            'Calendario',
            style: Theme.of(context).textTheme.titleLarge,
          ),
          const SizedBox(height: 12),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: TableCalendar<CalendarioPartido>(
                firstDay: DateTime.utc(2020, 1, 1),
                lastDay: DateTime.utc(2100, 12, 31),
                focusedDay: _focusedDay,
                startingDayOfWeek: StartingDayOfWeek.monday,
                selectedDayPredicate: (day) => _selectedDay != null && isSameDay(_selectedDay, day),
                eventLoader: _eventsForDay,
                onDaySelected: (selectedDay, focusedDay) {
                  final events = _eventsForDay(selectedDay);
                  setState(() {
                    _selectedDay = _dayKey(selectedDay);
                    _focusedDay = focusedDay;
                  });

                  // Solo abre el pop-up si el día tiene partidos (punto).
                  if (events.isNotEmpty) {
                    _showPartidosDiaDialog(
                      context,
                      day: selectedDay,
                      partidos: events,
                    );
                  }
                },
                onPageChanged: (focusedDay) async {
                  setState(() {
                    _focusedDay = focusedDay;
                  });
                  await _loadMonth(focusedDay);
                },
                calendarStyle: CalendarStyle(
                  markerDecoration: BoxDecoration(
                    color: Theme.of(context).colorScheme.primary,
                    shape: BoxShape.circle,
                  ),
                  todayDecoration: BoxDecoration(
                    color: Theme.of(context).colorScheme.secondaryContainer,
                    shape: BoxShape.circle,
                  ),
                  selectedDecoration: BoxDecoration(
                    color: Theme.of(context).colorScheme.primaryContainer,
                    shape: BoxShape.circle,
                  ),
                ),
                headerStyle: const HeaderStyle(
                  formatButtonVisible: false,
                  titleCentered: true,
                ),
              ),
            ),
          ),
          const SizedBox(height: 8),
        ],
      ),
    );
  }
}

class _PartidoItem extends StatelessWidget {
  const _PartidoItem({required this.partido, this.onEditar});

  final CalendarioPartido partido;
  final VoidCallback? onEditar;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final local = partido.fechaHora.toLocal();
    final timeLabel = TimeOfDay.fromDateTime(local).format(context);

    final estado = (partido.estado == null || partido.estado!.trim().isEmpty)
      ? '—'
      : _prettyEstadoPartido(partido.estado!);
    final lugar = (partido.lugar == null || partido.lugar!.trim().isEmpty)
      ? '—'
      : partido.lugar!.trim();
    final arbitroNombre = (partido.arbitroNombre == null || partido.arbitroNombre!.trim().isEmpty)
      ? '—'
      : partido.arbitroNombre!.trim();

    final vsTitle = _buildPartidoTitle(partido.equipos);

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(vsTitle, style: theme.textTheme.titleMedium),
            const SizedBox(height: 6),
            Text('Lugar: $lugar', style: theme.textTheme.bodyMedium),
            Text('Hora: $timeLabel', style: theme.textTheme.bodyMedium),
            Text('Árbitro: $arbitroNombre', style: theme.textTheme.bodyMedium),
            Text('Estado: $estado', style: theme.textTheme.bodyMedium),

            if ((partido.esArbitro || partido.esOrganizador) && onEditar != null) ...[
              const SizedBox(height: 10),
              Align(
                alignment: Alignment.centerRight,
                child: TextButton(
                  onPressed: () {
                    // Este item se muestra dentro del diálogo del día.
                    // Si editamos y guardamos, el diálogo seguiría mostrando
                    // la lista vieja (capturada), aunque el calendario se recargue.
                    // Cerramos el diálogo del día y luego abrimos el editor.
                    Navigator.of(context).pop();
                    Future.microtask(() => onEditar?.call());
                  },
                  child: const Text('Editar'),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
