// Key-value cache for external API responses, stored in SQLite so it survives page reloads
// and is shared by every user. Each entry remembers when it was fetched.
import { getDb } from '../db/database.js';

export async function readCache(key) {
  const row = getDb().prepare('SELECT payload, fetched_at FROM api_cache WHERE cache_key = ?').get(key);
  return row ? { data: JSON.parse(row.payload), fetchedAt: row.fetched_at } : null;
}

export async function writeCache(key, data, fetchedAt = Date.now()) {
  getDb().prepare(`INSERT INTO api_cache (cache_key, payload, fetched_at) VALUES (?, ?, ?)
                   ON CONFLICT(cache_key) DO UPDATE SET payload = excluded.payload, fetched_at = excluded.fetched_at`)
    .run(key, JSON.stringify(data), fetchedAt);
}

export async function clearCache() {
  getDb().exec('DELETE FROM api_cache');
}
