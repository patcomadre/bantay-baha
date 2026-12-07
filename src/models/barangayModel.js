// Data access for the barangays table.
import { getDb } from '../db/database.js';

const LATEST_LEVEL = `(SELECT a.level FROM advisories a WHERE a.barangay_id = b.id
                       ORDER BY a.created_at DESC, a.id DESC LIMIT 1)`;

export async function listBarangays() {
  return getDb().prepare(`SELECT b.*, ${LATEST_LEVEL} AS current_level FROM barangays b
                          ORDER BY b.municipality, b.name`).all();
}

export async function findBarangay(id) {
  return getDb().prepare(`SELECT b.*, ${LATEST_LEVEL} AS current_level FROM barangays b WHERE b.id = ?`).get(id) ?? null;
}

export async function createBarangay(data) {
  const result = getDb().prepare(`
    INSERT INTO barangays (name, municipality, latitude, longitude, elevation_m, population,
                           yellow_mm, orange_mm, red_mm, discharge_threshold)
    VALUES (:name, :municipality, :latitude, :longitude, :elevation_m, :population,
            :yellow_mm, :orange_mm, :red_mm, :discharge_threshold)`).run(data);
  return findBarangay(Number(result.lastInsertRowid));
}

export async function updateBarangay(id, fields) {
  const keys = Object.keys(fields);
  if (keys.length > 0) {
    const sets = keys.map((k) => `${k} = :${k}`).join(', ');
    getDb().prepare(`UPDATE barangays SET ${sets}, updated_at = datetime('now') WHERE id = :id`).run({ ...fields, id });
  }
  return findBarangay(id);
}

export async function deleteBarangay(id) {
  return getDb().prepare('DELETE FROM barangays WHERE id = ?').run(id).changes > 0;
}

export async function countResidents(id) {
  return getDb().prepare('SELECT COUNT(*) AS n FROM users WHERE barangay_id = ?').get(id).n;
}
