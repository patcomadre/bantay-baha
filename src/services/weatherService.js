// External API integration: Open-Meteo Forecast API and Open-Meteo Flood API (both free, no key).
// - Called only from the server, through our own /api/weather route.
// - Every call has a 5-second timeout (AbortSignal.timeout) and checks response.ok.
// - Results are cached in SQLite (api_cache) for CACHE_TTL_MINUTES to stay within free limits.
// - If Open-Meteo is down, the last cached copy is served and marked "stale" instead of crashing.
import { config } from '../config.js';
import { readCache, writeCache } from '../models/cacheModel.js';
import { HttpError } from '../utils/httpError.js';

export class WeatherApiError extends HttpError {
  constructor(message) {
    super(503, message);
    this.name = 'WeatherApiError';
  }
}

// GET a URL and parse JSON, turning every failure into a friendly WeatherApiError.
export async function fetchJson(url, timeoutMs = config.apiTimeoutMs) {
  let response;
  try {
    response = await fetch(url, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: { 'User-Agent': 'BantayBaha/1.0 (ELEC3 student project)' }
    });
  } catch (err) {
    const reason = err.name === 'TimeoutError' ? 'timed out' : 'could not be reached';
    throw new WeatherApiError(`The weather service ${reason}. Please try again in a few minutes.`);
  }
  if (response.status === 429) {
    throw new WeatherApiError('The weather service is busy (rate limit reached). Showing saved data if available.');
  }
  if (!response.ok) {
    throw new WeatherApiError(`The weather service returned an error (HTTP ${response.status}).`);
  }
  return response.json();
}

const round4 = (n) => Number(n).toFixed(4);

export function buildForecastUrl(lat, lon) {
  const url = new URL(config.forecastUrl);
  url.search = new URLSearchParams({
    latitude: round4(lat),
    longitude: round4(lon),
    hourly: 'precipitation,precipitation_probability',
    daily: 'precipitation_sum,precipitation_probability_max',
    timezone: 'Asia/Manila',
    forecast_days: '3'
  }).toString();
  return url.toString();
}

export function buildFloodUrl(lat, lon) {
  const url = new URL(config.floodUrl);
  url.search = new URLSearchParams({
    latitude: round4(lat),
    longitude: round4(lon),
    daily: 'river_discharge',
    forecast_days: '7'
  }).toString();
  return url.toString();
}

// Generic "cache first" helper. loader() is only called when the cache is missing or old.
export async function cached(key, loader, ttlMinutes = config.cacheTtlMinutes) {
  const entry = await readCache(key);
  const ageMs = entry ? Date.now() - entry.fetchedAt : Infinity;
  if (entry && ageMs < ttlMinutes * 60_000) {
    return { data: entry.data, fetchedAt: entry.fetchedAt, cached: true, stale: false };
  }
  try {
    const data = await loader();
    const fetchedAt = Date.now();
    await writeCache(key, data, fetchedAt);
    return { data, fetchedAt, cached: false, stale: false };
  } catch (err) {
    if (entry) {
      // API failed but we still have an older copy: serve it and say so.
      return { data: entry.data, fetchedAt: entry.fetchedAt, cached: true, stale: true, warning: err.message };
    }
    throw err;
  }
}

// Forecast written with async/await.
export async function getForecast(lat, lon) {
  return cached(`forecast:${round4(lat)},${round4(lon)}`, async () => {
    const json = await fetchJson(buildForecastUrl(lat, lon));
    if (!json.hourly?.time || !json.hourly?.precipitation) {
      throw new WeatherApiError('The weather service sent data in an unexpected format.');
    }
    // Keep only the fields we use.
    return {
      hourly: {
        time: json.hourly.time,
        precipitation: json.hourly.precipitation,
        precipitation_probability: json.hourly.precipitation_probability ?? []
      },
      daily: {
        time: json.daily?.time ?? [],
        precipitation_sum: json.daily?.precipitation_sum ?? [],
        precipitation_probability_max: json.daily?.precipitation_probability_max ?? []
      }
    };
  });
}

// River discharge written with a .then() / .catch() / .finally() chain.
// Flood data is optional: if it fails we return null and the advisory uses rainfall only.
export function getRiverDischarge(lat, lon) {
  const started = Date.now();
  let outcome = 'ok';
  return cached(`flood:${round4(lat)},${round4(lon)}`, () =>
    fetchJson(buildFloodUrl(lat, lon)).then((json) => ({
      time: json.daily?.time ?? [],
      river_discharge: json.daily?.river_discharge ?? []
    }))
  )
    .then((result) => ({ ...result, today: firstNumber(result.data.river_discharge) }))
    .catch((err) => {
      outcome = 'failed';
      return { data: null, today: null, warning: `River data unavailable: ${err.message}` };
    })
    .finally(() => {
      if (config.env === 'development') {
        console.log(`[flood-api] ${lat},${lon} ${outcome} in ${Date.now() - started} ms`);
      }
    });
}

export const firstNumber = (values = []) => values.find((v) => typeof v === 'number' && Number.isFinite(v)) ?? null;

// Current hour in Philippine time as "YYYY-MM-DDTHH:00" (matches Open-Meteo's local times).
export function manilaHourIso(date = new Date()) {
  const local = new Date(date.getTime() + 8 * 60 * 60 * 1000);
  return `${local.toISOString().slice(0, 13)}:00`;
}
