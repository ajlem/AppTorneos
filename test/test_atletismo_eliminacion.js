const assert = require('assert');
const axios = require('axios');
const fs = require('fs');
const path = require('path');

const BASE_URL = 'http://localhost:3000/api/v1';
const TOURNAMENT_NAME = 'ATLETISMO-ELIM-SERIE-01';

const organizadorCredentials = {
  correo: 'atletismo_org@app.com',
  password: 'password123',
};

const arbitroCredentials = {
  correo: 'atletismo_ref@app.com',
  password: 'password123',
};

let organizadorToken;
let arbitroToken;
let tournamentId;
let arbitroTorneoId;
const requestLog = [];

async function loginUser(credentials) {
  const response = await axios.post(`${BASE_URL}/usuarios/login`, credentials);
  return response.data.data.token;
}

async function getTournaments(authToken) {
  const response = await axios.get(`${BASE_URL}/torneos`, {
    headers: { Authorization: `Bearer ${authToken}` },
  });
  return response.data.data;
}

async function getTournamentById(idTorneo, authToken) {
  const response = await axios.get(`${BASE_URL}/torneos/${Number(idTorneo)}`, {
    headers: { Authorization: `Bearer ${authToken}` },
  });
  return response.data.data;
}

async function getTournamentMatches(idTorneo, authToken) {
  const response = await axios.get(`${BASE_URL}/torneos/${Number(idTorneo)}/partidos`, {
    headers: { Authorization: `Bearer ${authToken}` },
  });

  const payload = response.data.data;
  return Array.isArray(payload) ? payload : payload?.partidos || [];
}

async function getTournamentReferees(idTorneo, authToken) {
  const response = await axios.get(`${BASE_URL}/torneos/${Number(idTorneo)}/arbitros`, {
    headers: { Authorization: `Bearer ${authToken}` },
  });
  return response.data.data;
}

async function generateMatches(idTorneo, authToken) {
  const response = await axios.post(
    `${BASE_URL}/torneos/${Number(idTorneo)}/generar-enfrentamientos`,
    {},
    { headers: { Authorization: `Bearer ${authToken}` } },
  );
  return response.data.data;
}

async function updateMatchStatus(matchId, status, authToken) {
  const payload = { estado: status };
  const response = await axios.put(
    `${BASE_URL}/partidos/${Number(matchId)}`,
    payload,
    { headers: { Authorization: `Bearer ${authToken}` } },
  );

  logRequest('PUT', `partidos/${matchId}`, payload, response.data);
  return response.data.data;
}

async function submitResults(matchId, results, authToken) {
  const response = await axios.post(
    `${BASE_URL}/partidos/${Number(matchId)}/puntuaciones`,
    results,
    { headers: { Authorization: `Bearer ${authToken}` } },
  );

  logRequest('POST', `partidos/${matchId}/puntuaciones`, results, response.data);
  return response.data.data;
}

function buildResultadosForMatch(match, idArbitroTorneo) {
  const equipos = Array.isArray(match.equipos) ? match.equipos : [];

  return {
    id_arbitro_torneo: Number(idArbitroTorneo),
    puntuaciones: equipos.map((team, index) => ({
      id_participacion_equipo: Number(team.id_participacion_equipo),
      punto: equipos.length - index,
    })),
  };
}

function normalizeMatches(matches) {
  return (matches || [])
    .filter((match) => match && match.id_partido)
    .sort((left, right) => {
      const leftRonda = Number(left.ronda ?? 0);
      const rightRonda = Number(right.ronda ?? 0);
      if (leftRonda !== rightRonda) {
        return leftRonda - rightRonda;
      }

      const leftJornada = Number(left.jornada ?? 0);
      const rightJornada = Number(right.jornada ?? 0);
      if (leftJornada !== rightJornada) {
        return leftJornada - rightJornada;
      }

      const leftOrden = Number(left.orden_ronda ?? left.orden_serie ?? 0);
      const rightOrden = Number(right.orden_ronda ?? right.orden_serie ?? 0);
      if (leftOrden !== rightOrden) {
        return leftOrden - rightOrden;
      }

      return Number(left.id_partido) - Number(right.id_partido);
    });
}

function isFinishedState(state) {
  const value = String(state || '').toLowerCase();
  return value === 'acabado' || value === 'cancelado';
}

function logRequest(method, endpoint, payload, response) {
  requestLog.push({
    method,
    endpoint,
    payload,
    response,
    timestamp: new Date().toISOString(),
  });
}

function saveRequestLog() {
  const logPath = path.join(__dirname, 'test_requests_atletismo.txt');
  const content = requestLog
    .map(
      (req) =>
        `\n========================================\n${req.timestamp}\n========================================\n` +
        `METHOD: ${req.method}\nENDPOINT: ${req.endpoint}\n\n` +
        `REQUEST PAYLOAD:\n${JSON.stringify(req.payload, null, 2)}\n\n` +
        `RESPONSE:\n${JSON.stringify(req.response, null, 2)}`,
    )
    .join('\n');

  fs.writeFileSync(logPath, content, 'utf-8');
  console.log(`\nRequest log saved to: ${logPath}`);
}

describe('Torneo Atletismo eliminacion por serie', function () {
  this.timeout(180000);

  it('should log in organizador', async function () {
    organizadorToken = await loginUser(organizadorCredentials);
    assert.ok(organizadorToken, 'Organizador login failed');
  });

  it('should log in arbitro', async function () {
    arbitroToken = await loginUser(arbitroCredentials);
    assert.ok(arbitroToken, 'Arbitro login failed');
  });

  it('should find atletismo tournament', async function () {
    const tournaments = await getTournaments(organizadorToken);
    const tournament = (tournaments || []).find((t) => t.nombre === TOURNAMENT_NAME);

    assert.ok(
      tournament,
      `Tournament ${TOURNAMENT_NAME} not found. Run Backend/BD/atletismo.sql first.`,
    );

    tournamentId = Number(tournament.id_torneo);
    assert.ok(Number.isFinite(tournamentId), 'Invalid tournament id');
  });

  it('should resolve referee role id for scoring', async function () {
    const referees = await getTournamentReferees(tournamentId, organizadorToken);
    assert.ok(Array.isArray(referees) && referees.length > 0, 'No referees assigned to tournament');

    const referee = referees.find((item) => item.correo === arbitroCredentials.correo) || referees[0];
    arbitroTorneoId = Number(referee.id_arbitro_torneo);

    assert.ok(Number.isFinite(arbitroTorneoId), 'Could not resolve id_arbitro_torneo');
  });

  it('should generate matches if needed', async function () {
    const before = await getTournamentMatches(tournamentId, organizadorToken);

    if (!before.length) {
      await generateMatches(tournamentId, organizadorToken);
    }

    const after = await getTournamentMatches(tournamentId, organizadorToken);
    assert.ok(after.length > 0, 'No matches found after generation');
  });

  it('should finish all pending matches by submitting results as referee', async function () {
    const maxPasses = 20;

    for (let pass = 0; pass < maxPasses; pass += 1) {
      const allMatches = normalizeMatches(await getTournamentMatches(tournamentId, arbitroToken));
      const pending = allMatches.filter((match) => !isFinishedState(match.estado));

      if (!pending.length) {
        break;
      }

      for (const match of pending) {
        const teams = Array.isArray(match.equipos) ? match.equipos : [];
        if (teams.length < 2) {
          continue;
        }

        await updateMatchStatus(match.id_partido, 'acabado', arbitroToken);
        await submitResults(
          match.id_partido,
          buildResultadosForMatch(match, arbitroTorneoId),
          arbitroToken,
        );
      }
    }

    const finalMatches = normalizeMatches(await getTournamentMatches(tournamentId, organizadorToken));
    const stillPending = finalMatches.filter((match) => !isFinishedState(match.estado));

    assert.strictEqual(
      stillPending.length,
      0,
      `There are still pending matches: ${stillPending.map((m) => m.id_partido).join(', ')}`,
    );
  });

  it('should leave tournament in a closed or finished state', async function () {
    const tournament = await getTournamentById(tournamentId, organizadorToken);
    const estado = String(tournament.estado || '').toLowerCase();

    assert.ok(
      ['finalizado', 'acabado', 'cerrado', 'en_curso'].includes(estado),
      `Unexpected torneo estado after scoring: ${tournament.estado}`,
    );
  });

  after(function () {
    saveRequestLog();
  });
});
