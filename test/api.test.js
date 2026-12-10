// Endpoint tests: the real app runs on a random port with an in-memory, seeded database.
// Our own API is called with the real fetch; Open-Meteo calls are answered by a mock.
import './setup-env.js';
import { describe, test, before, after, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, makeClient, fakeForecast, fakeFlood, jsonResponse } from './helpers.js';
import { clearCache } from '../src/models/cacheModel.js';
import { SAMPLE_PASSWORD } from '../src/db/seedData.js';

const realFetch = globalThis.fetch;
let server;
let request;
const tokens = {};

// Replaces fetch: requests to our test server go through, Open-Meteo gets fake data.
function mockOpenMeteo({ rainPerHour = 0, discharge = 50, failForecast = false } = {}) {
  return mock.method(globalThis, 'fetch', async (url, options) => {
    const href = String(url);
    if (href.startsWith(server.baseUrl)) return realFetch(url, options);
    if (href.includes('flood-api')) return jsonResponse(fakeFlood(discharge));
    if (failForecast) return jsonResponse({ reason: 'down' }, 502);
    return jsonResponse(fakeForecast({ rainPerHour }));
  });
}

async function login(email) {
  const res = await request('POST', '/api/auth/login', { body: { email, password: SAMPLE_PASSWORD } });
  assert.equal(res.status, 200);
  return res.body.token;
}

before(async () => {
  server = await startTestServer();
  request = makeClient(server.baseUrl, realFetch);
  tokens.resident = await login('resident01@bantaybaha.test');   // barangay 1
  tokens.official = await login('official01@bantaybaha.test');   // barangay 1
  tokens.official2 = await login('official02@bantaybaha.test');  // barangay 2
  tokens.mdrrmo = await login('mdrrmo01@bantaybaha.test');
});
after(async () => { await server.close(); });
beforeEach(async () => { await clearCache(); });
afterEach(() => { mock.restoreAll(); });

describe('health and unknown routes', () => {
  test('GET /api/health returns ok', async () => {
    const res = await request('GET', '/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'ok');
  });
  test('sends the origin as Referer so OpenStreetMap serves the map tiles', async () => {
    const res = await request('GET', '/api/health');
    assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.match(res.headers.get('content-security-policy'), /img-src[^;]*https:\/\/tile\.openstreetmap\.org/);
  });

  test('unknown API route returns 404 JSON', async () => {
    const res = await request('GET', '/api/nothing-here');
    assert.equal(res.status, 404);
    assert.match(res.body.error, /No API endpoint/);
  });
  test('malformed JSON body returns 400', async () => {
    const res = await realFetch(`${server.baseUrl}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{bad' });
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: 'Request body is not valid JSON' });
  });
});

describe('auth', () => {
  test('register creates a resident (201) and returns a token', async () => {
    const res = await request('POST', '/api/auth/register', {
      body: { fullName: 'Test Resident', email: 'new.resident@example.test', password: 'Flood1234', barangayId: 3, phone: '09171234567' }
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.user.role, 'resident');
    assert.ok(res.body.token);
    assert.equal(res.body.user.password_hash, undefined, 'hash must never be returned');
    const me = await request('GET', '/api/auth/me', { token: res.body.token });
    assert.equal(me.body.user.email, 'new.resident@example.test');
  });
  test('register with a weak password returns 400', async () => {
    const res = await request('POST', '/api/auth/register', { body: { fullName: 'Weak', email: 'weak@example.test', password: '123', barangayId: 1 } });
    assert.equal(res.status, 400);
    assert.match(res.body.error, /Password/);
  });
  test('register with an existing email returns 409', async () => {
    const res = await request('POST', '/api/auth/register', { body: { fullName: 'Dup', email: 'resident01@bantaybaha.test', password: 'Flood1234', barangayId: 1 } });
    assert.equal(res.status, 409);
  });
  test('login also works with the username (part before @)', async () => {
    const res = await request('POST', '/api/auth/login', { body: { email: 'MDRRMO01', password: SAMPLE_PASSWORD } });
    assert.equal(res.status, 200);
    assert.equal(res.body.user.email, 'mdrrmo01@bantaybaha.test');
  });
  test('unknown username returns 401', async () => {
    const res = await request('POST', '/api/auth/login', { body: { email: 'nobody99', password: SAMPLE_PASSWORD } });
    assert.equal(res.status, 401);
  });
  test('wrong password returns 401', async () => {
    const res = await request('POST', '/api/auth/login', { body: { email: 'resident01@bantaybaha.test', password: 'nope12345' } });
    assert.equal(res.status, 401);
  });
  test('GET /api/auth/me without a token returns 401', async () => {
    assert.equal((await request('GET', '/api/auth/me')).status, 401);
  });
});

describe('barangays', () => {
  test('GET /api/barangays lists the 24 seeded barangays with their current level', async () => {
    const res = await request('GET', '/api/barangays');
    assert.equal(res.status, 200);
    assert.equal(res.body.barangays.length, 24);
    assert.ok('current_level' in res.body.barangays[0]);
  });
  test('GET /api/barangays/9999 returns 404', async () => {
    const res = await request('GET', '/api/barangays/9999');
    assert.equal(res.status, 404);
    assert.equal(res.body.error, 'Barangay not found');
  });
  test('residents cannot create barangays (403)', async () => {
    const res = await request('POST', '/api/barangays', { token: tokens.resident, body: {} });
    assert.equal(res.status, 403);
  });
  test('MDRRMO creates, updates and deletes a barangay', async () => {
    const body = { name: 'Test Bgy', municipality: 'Dagupan City', latitude: 16.05, longitude: 120.34, yellowMm: 30, orangeMm: 60, redMm: 90, dischargeThreshold: 100 };
    const created = await request('POST', '/api/barangays', { token: tokens.mdrrmo, body });
    assert.equal(created.status, 201);
    const id = created.body.barangay.id;
    const updated = await request('PUT', `/api/barangays/${id}`, { token: tokens.mdrrmo, body: { redMm: 120 } });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.barangay.red_mm, 120);
    assert.equal((await request('DELETE', `/api/barangays/${id}`, { token: tokens.mdrrmo })).status, 204);
    assert.equal((await request('GET', `/api/barangays/${id}`)).status, 404);
  });
  test('thresholds that do not increase are rejected (400)', async () => {
    const res = await request('PUT', '/api/barangays/1', { token: tokens.mdrrmo, body: { orangeMm: 10 } });
    assert.equal(res.status, 400);
    assert.match(res.body.error, /increase/);
  });
  test('deleting a barangay that still has users returns 409', async () => {
    const res = await request('DELETE', '/api/barangays/1', { token: tokens.mdrrmo });
    assert.equal(res.status, 409);
  });
});

describe('weather (Open-Meteo mocked)', () => {
  test('heavy rain gives a RED level with the hourly series', async () => {
    mockOpenMeteo({ rainPerHour: 6 }); // 6 mm/h x 24 h = 144 mm
    const res = await request('GET', '/api/weather/1');
    assert.equal(res.status, 200);
    assert.equal(res.body.level, 'RED');
    assert.equal(res.body.hourly.length, 24);
    assert.equal(res.body.rain24h, 144);
  });
  test('dry forecast gives NORMAL', async () => {
    mockOpenMeteo({ rainPerHour: 0, discharge: 10 });
    const res = await request('GET', '/api/weather/2');
    assert.equal(res.body.level, 'NORMAL');
    assert.equal(res.body.riverDischarge, 10);
    assert.deepEqual(res.body.river.river_discharge, [10, 10], 'the 7-day river series reaches the dashboard chart');
    assert.equal(res.headers.get('cache-control'), 'no-store', 'header is set before the response is sent');
  });
  test('Open-Meteo down returns 503 with a friendly message, server keeps running', async () => {
    mockOpenMeteo({ failForecast: true });
    const res = await request('GET', '/api/weather/3');
    assert.equal(res.status, 503);
    assert.match(res.body.error, /unavailable right now/);
    assert.equal((await request('GET', '/api/health')).status, 200);
  });
  test('unknown barangay returns 404, bad id returns 400', async () => {
    assert.equal((await request('GET', '/api/weather/9999')).status, 404);
    assert.equal((await request('GET', '/api/weather/abc')).status, 400);
  });
});

describe('advisories', () => {
  test('GET /api/advisories returns history and totals', async () => {
    const res = await request('GET', '/api/advisories?limit=5');
    assert.equal(res.status, 200);
    assert.equal(res.body.advisories.length, 5);
    assert.ok('RED' in res.body.totals);
  });
  test('invalid level filter returns 400', async () => {
    assert.equal((await request('GET', '/api/advisories?level=PURPLE')).status, 400);
  });
  test('residents cannot issue advisories (403)', async () => {
    const res = await request('POST', '/api/advisories', { token: tokens.resident, body: { barangayId: 1, level: 'RED' } });
    assert.equal(res.status, 403);
  });
  test('an official issues one for their own barangay (201) but not another (403)', async () => {
    const own = await request('POST', '/api/advisories', { token: tokens.official, body: { barangayId: 1, level: 'orange' } });
    assert.equal(own.status, 201);
    assert.equal(own.body.advisory.level, 'ORANGE');
    assert.equal(own.body.advisory.source, 'manual');
    assert.match(own.body.advisory.reference_code, /^ADV-\d{8}-[0-9A-F]{6}$/);
    const other = await request('POST', '/api/advisories', { token: tokens.official, body: { barangayId: 5, level: 'RED' } });
    assert.equal(other.status, 403);
  });
  test('missing level returns 400', async () => {
    const res = await request('POST', '/api/advisories', { token: tokens.mdrrmo, body: { barangayId: 1 } });
    assert.equal(res.status, 400);
    assert.match(res.body.error, /Level must be one of/);
  });
  test('MDRRMO edits and deletes an advisory; then it is 404', async () => {
    const created = await request('POST', '/api/advisories', { token: tokens.mdrrmo, body: { barangayId: 4, level: 'YELLOW', message: 'Monitor the Calmay river.' } });
    const id = created.body.advisory.id;
    const edited = await request('PUT', `/api/advisories/${id}`, { token: tokens.mdrrmo, body: { level: 'RED' } });
    assert.equal(edited.status, 200);
    assert.equal(edited.body.advisory.level, 'RED');
    assert.equal((await request('DELETE', `/api/advisories/${id}`, { token: tokens.mdrrmo })).status, 204);
    assert.equal((await request('GET', `/api/advisories/${id}`)).status, 404);
  });
  test('CSV export needs official or MDRRMO and returns text/csv', async () => {
    assert.equal((await request('GET', '/api/advisories/export.csv', { token: tokens.resident })).status, 403);
    const res = await request('GET', '/api/advisories/export.csv?barangayId=1', { token: tokens.official });
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /text\/csv/);
    assert.match(res.body, /^Reference,Issued \(UTC\),Municipality,Barangay,Level/);
  });
  test('automatic evaluation issues a new advisory when the level changes', async () => {
    mockOpenMeteo({ rainPerHour: 6 });
    const res = await request('POST', '/api/advisories/evaluate', { token: tokens.mdrrmo });
    assert.equal(res.status, 200);
    assert.equal(res.body.evaluated, 24);
    assert.equal(res.body.failed, 0);
    const latest = await request('GET', '/api/advisories?barangayId=2&limit=1');
    assert.equal(latest.body.advisories[0].level, 'RED');
    assert.equal(latest.body.advisories[0].source, 'auto');
  });
  test('stats returns daily counts', async () => {
    const res = await request('GET', '/api/advisories/stats?days=14');
    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.body.daily));
  });
});

describe('flood reports', () => {
  let reportId;
  test('requires login (401)', async () => {
    assert.equal((await request('GET', '/api/reports')).status, 401);
  });
  test('resident creates a report (201)', async () => {
    const res = await request('POST', '/api/reports', { token: tokens.resident, body: { waterLevel: 'knee', description: 'Water is knee-deep near the chapel.' } });
    assert.equal(res.status, 201);
    assert.equal(res.body.report.status, 'pending');
    assert.equal(res.body.report.barangay_id, 1);
    reportId = res.body.report.id;
  });
  test('invalid water level returns 400', async () => {
    const res = await request('POST', '/api/reports', { token: tokens.resident, body: { waterLevel: 'neck', description: 'Very deep water here now.' } });
    assert.equal(res.status, 400);
  });
  test('resident only sees their own reports', async () => {
    const res = await request('GET', '/api/reports', { token: tokens.resident });
    assert.ok(res.body.reports.every((r) => r.reporter_name === res.body.reports[0].reporter_name));
  });
  test('resident edits own pending report', async () => {
    const res = await request('PUT', `/api/reports/${reportId}`, { token: tokens.resident, body: { waterLevel: 'waist' } });
    assert.equal(res.status, 200);
    assert.equal(res.body.report.water_level, 'waist');
  });
  test('official of another barangay cannot see it (404); own official verifies it', async () => {
    assert.equal((await request('PUT', `/api/reports/${reportId}`, { token: tokens.official2, body: { status: 'verified' } })).status, 404);
    const res = await request('PUT', `/api/reports/${reportId}`, { token: tokens.official, body: { status: 'verified' } });
    assert.equal(res.status, 200);
    assert.equal(res.body.report.status, 'verified');
  });
  test('verified report can no longer be edited by the resident (409)', async () => {
    const res = await request('PUT', `/api/reports/${reportId}`, { token: tokens.resident, body: { description: 'Changing my story now.' } });
    assert.equal(res.status, 409);
  });
  test('resident deletes own report (204), then 404', async () => {
    assert.equal((await request('DELETE', `/api/reports/${reportId}`, { token: tokens.resident })).status, 204);
    assert.equal((await request('GET', `/api/reports/${reportId}`, { token: tokens.resident })).status, 404);
  });
});

describe('users (MDRRMO only)', () => {
  test('non-MDRRMO gets 403', async () => {
    assert.equal((await request('GET', '/api/users', { token: tokens.official })).status, 403);
  });
  test('lists users with at least 20 per role', async () => {
    const res = await request('GET', '/api/users', { token: tokens.mdrrmo });
    assert.equal(res.status, 200);
    for (const role of ['resident', 'official', 'mdrrmo']) {
      assert.ok(res.body.counts.find((c) => c.role === role).total >= 20, `${role} should have 20+ users`);
    }
  });
  test('creates an official, rejects invalid role, deletes the account', async () => {
    const bad = await request('POST', '/api/users', { token: tokens.mdrrmo, body: { fullName: 'X Y', email: 'x@example.test', password: 'Flood1234', role: 'mayor' } });
    assert.equal(bad.status, 400);
    const res = await request('POST', '/api/users', { token: tokens.mdrrmo, body: { fullName: 'Kap. Test', email: 'kap.test@example.test', password: 'Flood1234', role: 'official', barangayId: 21 } });
    assert.equal(res.status, 201);
    const id = res.body.user.id;
    const upd = await request('PUT', `/api/users/${id}`, { token: tokens.mdrrmo, body: { fullName: 'Kapitan Test' } });
    assert.equal(upd.body.user.full_name, 'Kapitan Test');
    assert.equal((await request('DELETE', `/api/users/${id}`, { token: tokens.mdrrmo })).status, 204);
    assert.equal((await request('GET', `/api/users/${id}`, { token: tokens.mdrrmo })).status, 404);
  });
});
