// Data access for the advisories table (advisory history).
import { getDb } from '../db/database.js';

const SELECT = `SELECT a.*, b.name AS barangay_name, b.municipality, u.full_name AS issued_by_name
                FROM advisories a
                JOIN barangays b ON b.id = a.barangay_id
                LEFT JOIN users u ON u.id = a.issued_by`;

export async function listAdvisories({ barangayId, level, source, limit = 100, offset = 0 } = {}) {
  const where = [];
  const params = { limit, offset };
  if (barangayId) { where.push('a.barangay_id = :barangayId'); params.barangayId = barangayId; }
  if (level) { where.push('a.level = :level'); params.level = level; }
  if (source) { where.push('a.source = :source'); params.source = source; }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  return getDb().prepare(`${SELECT} ${clause} ORDER BY a.created_at DESC, a.id DESC LIMIT :limit OFFSET :offset`).all(params);
}

export async function findAdvisory(id) {
  return getDb().prepare(`${SELECT} WHERE a.id = ?`).get(id) ?? null;
}

export async function latestAdvisoryFor(barangayId) {
  return getDb().prepare(`${SELECT} WHERE a.barangay_id = ? ORDER BY a.created_at DESC, a.id DESC LIMIT 1`).get(barangayId) ?? null;
}

export async function createAdvisory(data) {
  const row = {
    rain_24h_mm: null, max_hourly_mm: null, river_discharge: null, issued_by: null,
    created_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
    ...data
  };
  const result = getDb().prepare(`
    INSERT INTO advisories (reference_code, barangay_id, level, rain_24h_mm, max_hourly_mm, river_discharge,
                            message, source, issued_by, created_at)
    VALUES (:reference_code, :barangay_id, :level, :rain_24h_mm, :max_hourly_mm, :river_discharge,
            :message, :source, :issued_by, :created_at)`).run(row);
  return findAdvisory(Number(result.lastInsertRowid));
}

export async function updateAdvisory(id, fields) {
  const keys = Object.keys(fields);
  if (keys.length > 0) {
    const sets = keys.map((k) => `${k} = :${k}`).join(', ');
    getDb().prepare(`UPDATE advisories SET ${sets} WHERE id = :id`).run({ ...fields, id });
  }
  return findAdvisory(id);
}

export async function deleteAdvisory(id) {
  return getDb().prepare('DELETE FROM advisories WHERE id = ?').run(id).changes > 0;
}

// Daily counts per level for the last `days` days (for the history chart).
export async function dailyLevelCounts(days = 14) {
  return getDb().prepare(`SELECT date(created_at) AS day, level, COUNT(*) AS total
                          FROM advisories WHERE created_at >= datetime('now', :since)
                          GROUP BY day, level ORDER BY day`).all({ since: `-${days} days` });
}
