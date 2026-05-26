const assert = require('assert');
const axios = require('axios');
const fs = require('fs');
const path = require('path');

const BASE_URL = 'http://localhost:3000/api/v1';
const TOURNAMENT_NAME = 'Liga Futbol Test';

const organizadorCredentials = {
  correo: 'organizador@app.com',
  password: 'password123',
};

const arbitroCredentials = {
  correo: 'arbitro1@app.com',
  password: 'password123',
};

const adminCredentials = {
  correo: 'admin@app.com',
  password: 'password123',
};

let organizadorToken;
let arbitroToken;
let adminToken;
let tournamentId;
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

async function generateMatches(idTorneo, authToken) {
  const response = await axios.post(
    `${BASE_URL}/torneos/${Number(idTorneo)}/generar-enfrentamientos`,
    {},
    { headers: { Authorization: `Bearer ${authToken}` } },
  );
  return response.data.data;
}

function assertMatchesPlanificados(matches) {
  const estadosInvalidos = (matches || [])
    .filter((match) => String(match?.estado || '').toLowerCase() !== 'planificado')
    .map((match) => ({ id_partido: match.id_partido, estado: match.estado }));

  assert.deepStrictEqual(
    estadosInvalidos,
    [],
    `Generated matches must start as planificado, got: ${JSON.stringify(estadosInvalidos)}`,
  );
}

function assertMatchesPlanificadosFromJornada(matches, jornadaMinima) {
  const estadosInvalidos = (matches || [])
    .filter(
      (match) =>
        Number(match?.jornada) >= jornadaMinima &&
        String(match?.estado || '').toLowerCase() !== 'planificado',
    )
    .map((match) => ({
      id_partido: match.id_partido,
      jornada: match.jornada,
      estado: match.estado,
    }));

  assert.deepStrictEqual(
    estadosInvalidos,
    [],
    `Matches from jornada ${jornadaMinima} onward must stay planificado, got: ${JSON.stringify(estadosInvalidos)}`,
  );
}

async function getTournamentMatches(idTorneo, authToken) {
  const response = await axios.get(`${BASE_URL}/torneos/${Number(idTorneo)}/partidos`, {
    headers: { Authorization: `Bearer ${authToken}` },
  });
  const payload = response.data.data;
  return Array.isArray(payload) ? payload : payload?.partidos || [];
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
  const logPath = path.join(__dirname, 'test_requests_futbol.txt');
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
  console.log(`\n✓ Request log saved to: ${logPath}`);
}

function normalizeMatches(matches) {
  return matches
    .filter((match) => match && match.jornada !== null && match.jornada !== undefined)
    .sort((left, right) => {
      if (left.jornada !== right.jornada) {
        return Number(left.jornada) - Number(right.jornada);
      }
      if (left.fecha_hora && right.fecha_hora) {
        return new Date(left.fecha_hora).getTime() - new Date(right.fecha_hora).getTime();
      }
      return Number(left.id_partido) - Number(right.id_partido);
    });
}

function buildResultadosForMatch(match) {
  const equipos = Array.isArray(match.equipos) ? match.equipos : [];
  return {
    puntuaciones: equipos.map((team, index) => ({
      id_participacion_equipo: Number(team.id_participacion_equipo),
      punto: equipos.length - index,
    })),
    id_arbitro_torneo: 1,
  };
}

describe('Torneo Liga Futbol Test', function () {
  this.timeout(120000);

  it('should log in organizador', async function () {
    organizadorToken = await loginUser(organizadorCredentials);
    assert.ok(organizadorToken, 'Login failed, no token received');
  });

  it('should log in arbitro', async function () {
    arbitroToken = await loginUser(arbitroCredentials);
    assert.ok(arbitroToken, 'Arbitro login failed');
  });

  it('should log in admin', async function () {
    adminToken = await loginUser(adminCredentials);
    assert.ok(adminToken, 'Admin login failed');
  });

  it('should find Liga Futbol Test tournament', async function () {
    const tournaments = await getTournaments(organizadorToken);
    const tournament = tournaments.find((t) => t.nombre === TOURNAMENT_NAME);
    assert.ok(tournament, `Tournament ${TOURNAMENT_NAME} not found`);
    tournamentId = Number(tournament.id_torneo);
  });

  it('should generate matches for the tournament', async function () {
    const existingMatches = await getTournamentMatches(tournamentId, organizadorToken);
    if (existingMatches.length === 0) {
      await generateMatches(tournamentId, organizadorToken);
      const generatedMatches = await getTournamentMatches(tournamentId, organizadorToken);
      assertMatchesPlanificados(generatedMatches);
    }
    const after = await getTournamentMatches(tournamentId, organizadorToken);
    assert.ok(after.length > 0, 'No matches available after generation');
  });

  it('should process only half of the jornadas', async function () {
    const allMatches = normalizeMatches(await getTournamentMatches(tournamentId, arbitroToken));
    assert.ok(allMatches.length > 0, 'No matches found');

    const jornadas = Array.from(
      new Set(allMatches.map((match) => Number(match.jornada)).filter((value) => Number.isFinite(value))),
    ).sort((a, b) => a - b);

    const jornadasToProcess = jornadas.filter((jornada) => jornada <= 7);
    assert.ok(jornadasToProcess.length > 0, 'No jornadas available up to 7');

    for (const jornada of jornadasToProcess) {
      const jornadaMatches = allMatches.filter((match) => Number(match.jornada) === jornada);
      for (const match of jornadaMatches) {
        await updateMatchStatus(match.id_partido, 'acabado', arbitroToken);
        await submitResults(match.id_partido, buildResultadosForMatch(match), arbitroToken);
      }
    }

    const remainingMatches = normalizeMatches(await getTournamentMatches(tournamentId, arbitroToken));
    const remainingJornadas = Array.from(
      new Set(remainingMatches.map((match) => Number(match.jornada)).filter((value) => Number.isFinite(value))),
    ).sort((a, b) => a - b);

    assert.ok(
      remainingJornadas.some((jornada) => jornada > 7),
      'Expected jornadas after 7 to remain available',
    );
    assertMatchesPlanificadosFromJornada(remainingMatches, 8);
    assert.ok(jornadasToProcess.every((jornada) => jornada <= 7), 'Did not limit processing to jornada 7');
  });

  after(function () {
    saveRequestLog();
  });
});