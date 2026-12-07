// Central configuration. Values come from environment variables (.env in development,
// the platform's settings on Render) with safe defaults.
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '..');

const toNumber = (value, fallback) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

const secret = process.env.SESSION_SECRET;
if (!secret && process.env.NODE_ENV !== 'test') {
  console.warn('[config] SESSION_SECRET is not set: using a random secret (logins reset on restart).');
}

export const config = Object.freeze({
  port: toNumber(process.env.PORT, 3000),
  env: process.env.NODE_ENV ?? 'development',
  sessionSecret: secret || crypto.randomBytes(32).toString('hex'),
  tokenTtlHours: 12,
  dbPath: process.env.DB_PATH ?? path.join(ROOT_DIR, 'data', 'bantaybaha.db'),
  cacheTtlMinutes: toNumber(process.env.CACHE_TTL_MINUTES, 30),
  autoEvaluateMinutes: toNumber(process.env.AUTO_EVALUATE_MINUTES, 60),
  forecastUrl: process.env.OPEN_METEO_FORECAST_URL ?? 'https://api.open-meteo.com/v1/forecast',
  floodUrl: process.env.OPEN_METEO_FLOOD_URL ?? 'https://flood-api.open-meteo.com/v1/flood',
  apiTimeoutMs: 5000,
  logDir: path.join(ROOT_DIR, 'logs')
});
