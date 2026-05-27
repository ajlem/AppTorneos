const assert = require('assert');
const axios = require('axios');

const BASE_URL = 'http://localhost:3000/api/v1';
const TEST_RUN_ID = Date.now();
const PASSWORD = 'password123';
const CATEGORY_NAME = 'basket';

const organizerProfile = {
  correo: `organizer_basket_${TEST_RUN_ID}@app.com`,
  nombre_usuario: `organizer_basket_${TEST_RUN_ID}`,
  password: PASSWORD,
};

const refereeProfile = {
  correo: `referee_basket_${TEST_RUN_ID}@app.com`,
  nombre_usuario: `referee_basket_${TEST_RUN_ID}`,
  password: PASSWORD,
};

const teamProfiles = Array.from({ length: 4 }, (_, index) => ({
  correo: `team_basket_${TEST_RUN_ID}_${index + 1}@app.com`,
  nombre_usuario: `team_basket_${TEST_RUN_ID}_${index + 1}`,
  password: PASSWORD,
}));

let organizer;
let referee;
let categoryId;
let eliminationTypeId;
let tournamentId;
let refereeTournamentRoleId;

async function api(method, path, data, token) {
  const response = await axios({
    method,
    url: `${BASE_URL}${path}`,
    data,
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });

  return response.data?.data ?? response.data;
}

async function registerUser(profile) {
  return api('post', '/usuarios/register', profile);
}

async function loginUser(profile) {
  const result = await api('post', '/usuarios/login', {
    correo: profile.correo,
    password: profile.password,
  });

  return {
    token: result.token,
    user: result.usuario,
  };
}

async function findOrCreateCategory() {
  const categories = await api('get', '/categorias');
  const existing = Array.isArray(categories)
    ? categories.find((item) => String(item.nombre).toLowerCase() === CATEGORY_NAME)
    : null;

  if (existing) {
    assert.strictEqual(
      Number(existing.participantes_por_partida),
      2,
      'La categoria basket ya existe pero no tiene 2 participantes por partido',
    );
    return existing;
  }

  return api('post', '/categorias', {
    nombre: CATEGORY_NAME,
    participantes_por_partida: 2,
    descripcion: 'Categoria basket creada por test de eliminacion directa',
  });
}

async function findEliminationType() {
  const types = await api('get', '/tipos-torneo');
  const list = Array.isArray(types) ? types : types?.tipos_torneo || [];
  const type = list.find((item) =>
    String(item.nombre || '').toLowerCase().includes('elimin'),
  );

  assert.ok(type, 'No se encontro el tipo de torneo de eliminacion directa');
  return type;
}

async function createTournament(idCategoria, idTipoTorneo, idOrganizador) {
  return api('post', '/torneos', {
    nombre: `Basket Eliminacion E2E ${TEST_RUN_ID}`,
    descripcion: 'Test end-to-end de categoria basket con eliminacion directa',
    id_categoria: idCategoria,
    id_tipo_torneo: idTipoTorneo,
    id_organizador: idOrganizador,
    estado: 'inscripcion_abierta',
    fecha_inicio: new Date().toISOString(),
    preferencia_horario: {
      dias: ['lunes', 'miercoles', 'viernes'],
    },
  });
}

async function createTeam(profile, idCategoria, position) {
  return api('post', '/equipos', {
    nombre: `basket_team_${TEST_RUN_ID}_${position}`,
    id_categoria: idCategoria,
    id_usuario: profile.id_usuario,
  });
}

async function createParticipation(idTorneo, idEquipo) {
  return api('post', '/participaciones', {
    id_torneo: idTorneo,
    id_equipo: idEquipo,
    estado: 'jugando',
  });
}

async function inviteReferee(idTorneo, idInvitador, idInvitado) {
  return api('post', '/invitaciones/arbitro', {
    id_torneo: idTorneo,
    id_usuario_invitador: idInvitador,
    id_usuario_invitado: idInvitado,
    titulo: 'Invitacion arbitro basket',
    mensaje: 'Necesitamos arbitro para el torneo basket de eliminacion directa',
  });
}

async function acceptInvitation(idInvitacion) {
  return api('post', `/invitaciones/${idInvitacion}/aceptar`);
}

async function getTournamentMatches(idTorneo, token) {
  const payload = await api('get', `/torneos/${Number(idTorneo)}/partidos`, null, token);
  return Array.isArray(payload) ? payload : payload?.partidos || [];
}

async function getTournamentById(idTorneo, token) {
  return api('get', `/torneos/${Number(idTorneo)}`, null, token);
}

async function getRefereeRoleId(idUsuario) {
  const calendar = await api('get', `/usuarios/${Number(idUsuario)}/calendario`);
  const partidos = Array.isArray(calendar?.partidos) ? calendar.partidos : [];
  const roleId = partidos.find((item) => item.mi_id_arbitro_torneo)?.mi_id_arbitro_torneo;

  assert.ok(roleId, 'No se pudo obtener el id_arbitro_torneo del arbitro');
  return Number(roleId);
}

async function updateMatchStatus(idPartido, estado, token) {
  return api('put', `/partidos/${Number(idPartido)}`, { estado }, token);
}

async function submitMatchResults(match, token) {
  const equipos = Array.isArray(match.equipos) ? match.equipos : [];
  assert.strictEqual(equipos.length, 2, 'Cada partido debe tener 2 equipos');

  return api('post', `/partidos/${Number(match.id_partido)}/puntuaciones`, {
    id_arbitro_torneo: refereeTournamentRoleId,
    acta: {
      test_run_id: TEST_RUN_ID,
      partido: Number(match.id_partido),
    },
    puntuaciones: equipos.map((equipo, index) => ({
      id_participacion_equipo: Number(equipo.id_participacion_equipo),
      punto: 2 - index,
    })),
  }, token);
}

async function processEliminationBracket(token) {
  const maxIterations = 10;

  for (let iteration = 0; iteration < maxIterations; iteration += 1) {
    const matches = await getTournamentMatches(tournamentId, token);
    const pendingMatches = matches
      .filter((match) => match && match.ronda !== null && match.ronda !== undefined)
      .filter((match) => !['acabado', 'cancelado'].includes(String(match.estado)))
      .sort((left, right) => {
        if (Number(left.ronda) !== Number(right.ronda)) {
          return Number(left.ronda) - Number(right.ronda);
        }
        if (Number(left.orden_ronda || 0) !== Number(right.orden_ronda || 0)) {
          return Number(left.orden_ronda || 0) - Number(right.orden_ronda || 0);
        }
        return Number(left.id_partido) - Number(right.id_partido);
      });

    if (!pendingMatches.length) {
      return;
    }

    for (const match of pendingMatches) {
      await updateMatchStatus(match.id_partido, 'acabado', token);
      await submitMatchResults(match, token);
    }
  }

  throw new Error('El bracket de eliminacion no termino dentro del limite esperado');
}

describe('Basket eliminacion directa end-to-end', function () {
  this.timeout(120000);

  it('crea categoria, torneo, arbitro y resuelve todo el bracket', async function () {
    await registerUser(organizerProfile);
    await registerUser(refereeProfile);

    for (const profile of teamProfiles) {
      await registerUser(profile);
    }

    organizer = await loginUser(organizerProfile);
    referee = await loginUser(refereeProfile);

    categoryId = await findOrCreateCategory();
    eliminationTypeId = await findEliminationType();

    const tournament = await createTournament(
      categoryId.id_categoria,
      eliminationTypeId.id_tipo_torneo,
      organizer.user.id_usuario,
    );
    tournamentId = tournament.id_torneo;

    for (let index = 0; index < teamProfiles.length; index += 1) {
      const teamUser = await loginUser(teamProfiles[index]);
      const team = await createTeam(teamUser.user, categoryId.id_categoria, index + 1);
      await createParticipation(tournamentId, team.id_equipo);
    }

    const invitation = await inviteReferee(
      tournamentId,
      organizer.user.id_usuario,
      referee.user.id_usuario,
    );
    await acceptInvitation(invitation.id_invitacion);

    refereeTournamentRoleId = await getRefereeRoleId(referee.user.id_usuario);

    await api('post', `/torneos/${Number(tournamentId)}/bracket/eliminacion/generar`, {}, organizer.token);

    const firstRoundMatches = await getTournamentMatches(tournamentId, organizer.token);
    assert.ok(firstRoundMatches.length > 0, 'No se generaron partidos del bracket');

    await processEliminationBracket(referee.token);

    const finalTournament = await getTournamentById(tournamentId, organizer.token);
    assert.strictEqual(finalTournament.estado, 'finalizado');
    assert.ok(finalTournament.id_campeon_participacion, 'El torneo no guardo campeon');

    const finalMatches = await getTournamentMatches(tournamentId, organizer.token);
    const pendingMatches = finalMatches.filter((match) => !['acabado', 'cancelado'].includes(String(match.estado)));
    assert.strictEqual(pendingMatches.length, 0, 'Quedaron partidos pendientes');
  });
});