// Data access for the users table. password_hash is never returned by the public helpers.
import { getDb } from '../db/database.js';

const PUBLIC_COLUMNS = `u.id, u.full_name, u.email, u.role, u.barangay_id, u.phone, u.created_at,
                        b.name AS barangay_name, b.municipality`;

export async function findUserByEmail(email) {
  return getDb().prepare('SELECT * FROM users WHERE email = ?').get(email) ?? null;
}

// Username = the part of the email before "@" (mdrrmo01 for mdrrmo01@bantaybaha.test).
export async function findUsersByUsername(username) {
  return getDb().prepare("SELECT * FROM users WHERE lower(substr(email, 1, instr(email, '@') - 1)) = ?").all(username);
}

export async function findUserById(id) {
  return getDb().prepare(`SELECT ${PUBLIC_COLUMNS} FROM users u
                          LEFT JOIN barangays b ON b.id = u.barangay_id WHERE u.id = ?`).get(id) ?? null;
}

export async function listUsers({ role, limit = 200 } = {}) {
  const where = role ? 'WHERE u.role = :role' : '';
  return getDb().prepare(`SELECT ${PUBLIC_COLUMNS} FROM users u
                          LEFT JOIN barangays b ON b.id = u.barangay_id
                          ${where} ORDER BY u.role, u.full_name LIMIT :limit`).all(role ? { role, limit } : { limit });
}

export async function createUser({ full_name, email, password_hash, role, barangay_id = null, phone = null }) {
  const result = getDb().prepare(`INSERT INTO users (full_name, email, password_hash, role, barangay_id, phone)
                                  VALUES (?, ?, ?, ?, ?, ?)`).run(full_name, email, password_hash, role, barangay_id, phone);
  return findUserById(Number(result.lastInsertRowid));
}

export async function updateUser(id, fields) {
  const keys = Object.keys(fields);
  if (keys.length > 0) {
    const sets = keys.map((k) => `${k} = :${k}`).join(', ');
    getDb().prepare(`UPDATE users SET ${sets} WHERE id = :id`).run({ ...fields, id });
  }
  return findUserById(id);
}

export async function deleteUser(id) {
  return getDb().prepare('DELETE FROM users WHERE id = ?').run(id).changes > 0;
}

export async function countUsersByRole() {
  return getDb().prepare('SELECT role, COUNT(*) AS total FROM users GROUP BY role').all();
}
