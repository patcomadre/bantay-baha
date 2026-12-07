// SQLite connection and schema, using Node's built-in node:sqlite module (Node 22.13+).
// No native npm package is needed, so `npm start` works on Windows, macOS, Linux and Render.
//
// Note on sync vs async: node:sqlite's DatabaseSync runs each query synchronously. Queries here
// touch a small local file and finish in well under a millisecond, so this is acceptable. The
// model functions still expose an async (Promise) interface, so the rest of the app is written
// with async/await and the database could be swapped for a hosted one without changing callers.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from '../config.js';

let db = null;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS barangays (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  name                TEXT    NOT NULL,
  municipality        TEXT    NOT NULL,
  latitude            REAL    NOT NULL,
  longitude           REAL    NOT NULL,
  elevation_m         REAL    NOT NULL DEFAULT 0,
  population          INTEGER NOT NULL DEFAULT 0,
  yellow_mm           REAL    NOT NULL,   -- 24-hour rainfall that triggers YELLOW
  orange_mm           REAL    NOT NULL,   -- 24-hour rainfall that triggers ORANGE
  red_mm              REAL    NOT NULL,   -- 24-hour rainfall that triggers RED
  discharge_threshold REAL    NOT NULL,   -- river discharge (m3/s) that raises the level
  created_at          TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at          TEXT    NOT NULL DEFAULT (datetime('now')),
  UNIQUE (name, municipality)
);

CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name     TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('resident', 'official', 'mdrrmo')),
  barangay_id   INTEGER REFERENCES barangays(id) ON DELETE RESTRICT,
  phone         TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS advisories (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  reference_code  TEXT    NOT NULL UNIQUE,
  barangay_id     INTEGER NOT NULL REFERENCES barangays(id) ON DELETE CASCADE,
  level           TEXT    NOT NULL CHECK (level IN ('NORMAL', 'YELLOW', 'ORANGE', 'RED')),
  rain_24h_mm     REAL,
  max_hourly_mm   REAL,
  river_discharge REAL,
  message         TEXT    NOT NULL,
  source          TEXT    NOT NULL CHECK (source IN ('auto', 'manual')),
  issued_by       INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at      TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS flood_reports (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  barangay_id INTEGER NOT NULL REFERENCES barangays(id) ON DELETE CASCADE,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  water_level TEXT    NOT NULL CHECK (water_level IN ('ankle', 'knee', 'waist', 'chest')),
  description TEXT    NOT NULL,
  status      TEXT    NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'dismissed')),
  verified_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS api_cache (
  cache_key  TEXT PRIMARY KEY,
  payload    TEXT NOT NULL,          -- JSON text
  fetched_at INTEGER NOT NULL        -- Unix time in ms
);

CREATE INDEX IF NOT EXISTS idx_advisories_barangay ON advisories (barangay_id, created_at);
CREATE INDEX IF NOT EXISTS idx_reports_barangay ON flood_reports (barangay_id, created_at);
`;

export function getDb() {
  if (db) return db;
  if (config.dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });
  }
  db = new DatabaseSync(config.dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec(SCHEMA);
  return db;
}

export function closeDb() {
  if (db) {
    db.close();
    db = null;
  }
}

// Runs fn inside a transaction; rolls back if it throws.
export function transaction(fn) {
  const conn = getDb();
  conn.exec('BEGIN');
  try {
    const result = fn(conn);
    conn.exec('COMMIT');
    return result;
  } catch (err) {
    conn.exec('ROLLBACK');
    throw err;
  }
}
