// Starts the real Express app on a random free port with a seeded in-memory database.
import './setup-env.js';
import { createApp } from '../src/app.js';
import { seedDatabase } from '../src/db/seed.js';
import { closeDb } from '../src/db/database.js';

export async function startTestServer() {
  await seedDatabase();
  const app = createApp();
  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  return {
    baseUrl,
    async close() {
      await new Promise((resolve) => server.close(resolve));
      closeDb();
    }
  };
}

// Calls our API with the real (un-mocked) fetch and returns { status, body }.
export function makeClient(baseUrl, realFetch = globalThis.fetch) {
  return async function request(method, path, { body, token } = {}) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await realFetch(`${baseUrl}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await res.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = text; }
    return { status: res.status, body: json, headers: res.headers };
  };
}

// Fake Open-Meteo responses used when fetch is mocked.
export function fakeForecast({ rainPerHour = 0, hours = 72 } = {}) {
  const start = Date.now() + 8 * 3600_000 - 2 * 3600_000; // starts 2 hours ago, Manila time
  const time = Array.from({ length: hours }, (_, i) => new Date(start + i * 3600_000).toISOString().slice(0, 13) + ':00');
  return {
    hourly: { time, precipitation: time.map(() => rainPerHour), precipitation_probability: time.map(() => 80) },
    daily: { time: ['2026-12-08', '2026-12-09', '2026-12-10'], precipitation_sum: [rainPerHour * 24, 0, 0], precipitation_probability_max: [80, 10, 5] }
  };
}

export const fakeFlood = (discharge = 50) => ({ daily: { time: ['2026-12-08', '2026-12-09'], river_discharge: [discharge, discharge] } });

export const jsonResponse = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
