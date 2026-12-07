// External API tests. fetch is replaced with mock.method() so tests never use the internet.
import './setup-env.js';
import { describe, test, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { getForecast, getRiverDischarge, fetchJson, WeatherApiError, buildForecastUrl, manilaHourIso, firstNumber } from '../src/services/weatherService.js';
import { clearCache, writeCache } from '../src/models/cacheModel.js';
import { fakeForecast, fakeFlood, jsonResponse } from './helpers.js';

beforeEach(async () => { await clearCache(); });
afterEach(() => { mock.restoreAll(); });

describe('fetchJson', () => {
  test('resolves with parsed JSON on HTTP 200', async () => {
    mock.method(globalThis, 'fetch', async () => jsonResponse({ ok: 1 }));
    assert.deepEqual(await fetchJson('https://example.test'), { ok: 1 });
  });
  test('rejects with a friendly error on HTTP 500', async () => {
    mock.method(globalThis, 'fetch', async () => jsonResponse({}, 500));
    await assert.rejects(fetchJson('https://example.test'), (err) => err instanceof WeatherApiError && err.status === 503 && /HTTP 500/.test(err.message));
  });
  test('rejects with a rate-limit message on HTTP 429', async () => {
    mock.method(globalThis, 'fetch', async () => jsonResponse({}, 429));
    await assert.rejects(fetchJson('https://example.test'), /rate limit/);
  });
  test('rejects with "timed out" when the request is aborted by the timeout', async () => {
    mock.method(globalThis, 'fetch', async () => { throw new DOMException('timeout', 'TimeoutError'); });
    await assert.rejects(fetchJson('https://example.test'), /timed out/);
  });
  test('rejects when the network is down', async () => {
    mock.method(globalThis, 'fetch', async () => { throw new TypeError('fetch failed'); });
    await assert.rejects(fetchJson('https://example.test'), /could not be reached/);
  });
});

describe('getForecast with caching', () => {
  test('first call fetches, second call is served from cache', async () => {
    const fetchMock = mock.method(globalThis, 'fetch', async () => jsonResponse(fakeForecast({ rainPerHour: 2 })));
    const first = await getForecast(16.0468, 120.3436);
    const second = await getForecast(16.0468, 120.3436);
    assert.equal(first.cached, false);
    assert.equal(second.cached, true);
    assert.equal(fetchMock.mock.callCount(), 1);
    assert.equal(second.data.hourly.precipitation[0], 2);
  });
  test('calls Open-Meteo with the right parameters', async () => {
    const fetchMock = mock.method(globalThis, 'fetch', async () => jsonResponse(fakeForecast()));
    await getForecast(16.0468, 120.3436);
    const url = new URL(fetchMock.mock.calls[0].arguments[0]);
    assert.equal(url.hostname, 'api.open-meteo.com');
    assert.equal(url.searchParams.get('hourly'), 'precipitation,precipitation_probability');
    assert.equal(url.searchParams.get('timezone'), 'Asia/Manila');
    assert.ok(fetchMock.mock.calls[0].arguments[1].signal instanceof AbortSignal, 'request must have a timeout signal');
  });
  test('serves the stale cached copy when the API fails after the cache expired', async () => {
    await writeCache('forecast:16.0468,120.3436', { hourly: fakeForecast({ rainPerHour: 1 }).hourly, daily: {} }, Date.now() - 2 * 3600_000);
    mock.method(globalThis, 'fetch', async () => jsonResponse({}, 503));
    const result = await getForecast(16.0468, 120.3436);
    assert.equal(result.stale, true);
    assert.match(result.warning, /HTTP 503/);
  });
  test('rejects when the API fails and nothing is cached', async () => {
    mock.method(globalThis, 'fetch', async () => jsonResponse({}, 500));
    await assert.rejects(getForecast(16.0468, 120.3436), WeatherApiError);
  });
  test('rejects when Open-Meteo sends an unexpected shape', async () => {
    mock.method(globalThis, 'fetch', async () => jsonResponse({ hello: 'world' }));
    await assert.rejects(getForecast(16.0468, 120.3436), /unexpected format/);
  });
});

describe('getRiverDischarge (.then/.catch/.finally chain)', () => {
  test('resolves with today\'s discharge', async () => {
    mock.method(globalThis, 'fetch', async () => jsonResponse(fakeFlood(175.5)));
    const result = await getRiverDischarge(16.0468, 120.3436);
    assert.equal(result.today, 175.5);
  });
  test('resolves with null (does not reject) when the Flood API is down', async () => {
    mock.method(globalThis, 'fetch', async () => jsonResponse({}, 500));
    const result = await getRiverDischarge(16.0468, 120.3436);
    assert.equal(result.today, null);
    assert.match(result.warning, /River data unavailable/);
  });
});

describe('helpers', () => {
  test('manilaHourIso converts UTC to Philippine time (UTC+8)', () => {
    assert.equal(manilaHourIso(new Date('2026-12-07T20:30:00Z')), '2026-12-08T04:00');
  });
  test('firstNumber skips nulls; boundary empty list gives null', () => {
    assert.equal(firstNumber([null, 3, 4]), 3);
    assert.equal(firstNumber([]), null);
  });
  test('buildForecastUrl rounds coordinates to 4 decimals', () => {
    assert.match(buildForecastUrl(16.046812345, 120.3), /latitude=16\.0468&longitude=120\.3000/);
  });
});
