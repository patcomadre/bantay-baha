// Data access for flood_reports (ground reports sent by residents).
import { getDb } from '../db/database.js';

const SELECT = `SELECT r.*, b.name AS barangay_name, b.municipality, u.full_name AS reporter_name,
                       v.full_name AS verified_by_name
                FROM flood_reports r
                JOIN barangays b ON b.id = r.barangay_id
                JOIN users u ON u.id = r.user_id
                LEFT JOIN users v ON v.id = r.verified_by`;

export async function listReports({ userId, barangayId, status, limit = 100 } = {}) {
  const where = [];
  const params = { limit };
  if (userId) { where.push('r.user_id = :userId'); params.userId = userId; }
  if (barangayId) { where.push('r.barangay_id = :barangayId'); params.barangayId = barangayId; }
  if (status) { where.push('r.status = :status'); params.status = status; }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  return getDb().prepare(`${SELECT} ${clause} ORDER BY r.created_at DESC, r.id DESC LIMIT :limit`).all(params);
}

export async function findReport(id) {
  return getDb().prepare(`${SELECT} WHERE r.id = ?`).get(id) ?? null;
}

export async function createReport({ barangay_id, user_id, water_level, description }) {
  const result = getDb().prepare(`INSERT INTO flood_reports (barangay_id, user_id, water_level, description)
                                  VALUES (?, ?, ?, ?)`).run(barangay_id, user_id, water_level, description);
  return findReport(Number(result.lastInsertRowid));
}

export async function updateReport(id, fields) {
  const keys = Object.keys(fields);
  if (keys.length > 0) {
    const sets = keys.map((k) => `${k} = :${k}`).join(', ');
    getDb().prepare(`UPDATE flood_reports SET ${sets}, updated_at = datetime('now') WHERE id = :id`).run({ ...fields, id });
  }
  return findReport(id);
}

export async function deleteReport(id) {
  return getDb().prepare('DELETE FROM flood_reports WHERE id = ?').run(id).changes > 0;
}
