// Seed script: `npm run seed` wipes the database and loads sample data.
// The server also calls seedIfEmpty() at start-up so a fresh Render deploy is never empty.
//
// Sample data (all fictional people): 24 barangays, 25 residents, 20 barangay officials,
// 20 MDRRMO staff, 48 advisories and 30 flood reports. Every password is hashed with scrypt.
import { pathToFileURL } from 'node:url';
import { getDb, closeDb, transaction } from './database.js';
import { BARANGAYS, FIRST_NAMES, LAST_NAMES, REPORT_TEXTS, SAMPLE_PASSWORD } from './seedData.js';
import { hashPassword, generateReferenceCode } from '../services/authService.js';
import { buildAdvisoryMessage, LEVELS } from '../services/advisoryRules.js';

export const SEED_COUNTS = { residents: 25, officials: 20, mdrrmo: 20, advisories: 48, reports: 30 };

// Small deterministic random generator so every seed run gives the same data.
function makeRandom(seed = 2026) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

const pad = (n) => String(n).padStart(2, '0');
const sqlTime = (date) => date.toISOString().slice(0, 19).replace('T', ' ');

function buildUsers() {
  const users = [];
  const add = (role, count, prefix, barangayFor) => {
    for (let i = 1; i <= count; i++) {
      const first = FIRST_NAMES[(i * 7 + role.length) % FIRST_NAMES.length];
      const last = LAST_NAMES[(i * 3 + role.length * 5) % LAST_NAMES.length];
      users.push({
        full_name: `${first} ${last}`,
        email: `${prefix}${pad(i)}@bantaybaha.test`,
        role,
        barangay_id: barangayFor(i),
        phone: `0917${String(1000000 + i * 7919 + role.length * 131).slice(-7)}`
      });
    }
  };
  add('resident', SEED_COUNTS.residents, 'resident', (i) => ((i - 1) % BARANGAYS.length) + 1);
  add('official', SEED_COUNTS.officials, 'official', (i) => i); // one official per barangay 1..20
  add('mdrrmo', SEED_COUNTS.mdrrmo, 'mdrrmo', () => null);
  return users;
}

export async function seedDatabase({ reset = true } = {}) {
  const db = getDb();
  const users = buildUsers();
  // Hash all passwords in parallel (async, non-blocking scrypt).
  const hashes = await Promise.all(users.map(() => hashPassword(SAMPLE_PASSWORD)));
  const random = makeRandom();

  transaction(() => {
    if (reset) {
      ['flood_reports', 'advisories', 'users', 'barangays', 'api_cache'].forEach((t) => db.exec(`DELETE FROM ${t}`));
      db.exec("DELETE FROM sqlite_sequence");
    }

    const insertBarangay = db.prepare(`INSERT INTO barangays (name, municipality, latitude, longitude, elevation_m, population,
      yellow_mm, orange_mm, red_mm, discharge_threshold) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    BARANGAYS.forEach((row) => insertBarangay.run(...row));

    const insertUser = db.prepare(`INSERT INTO users (full_name, email, password_hash, role, barangay_id, phone)
      VALUES (?, ?, ?, ?, ?, ?)`);
    users.forEach((u, i) => insertUser.run(u.full_name, u.email, hashes[i], u.role, u.barangay_id, u.phone));

    // Advisory history over the last 14 days. Officials (ids 26-45) and MDRRMO (46-65) issue the manual ones.
    const insertAdvisory = db.prepare(`INSERT INTO advisories (reference_code, barangay_id, level, rain_24h_mm, max_hourly_mm,
      river_discharge, message, source, issued_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const weights = ['NORMAL', 'NORMAL', 'YELLOW', 'YELLOW', 'YELLOW', 'ORANGE', 'ORANGE', 'RED'];
    for (let i = 0; i < SEED_COUNTS.advisories; i++) {
      const barangayIndex = i % BARANGAYS.length;
      const [name, town, , , , , yellow, orange, red] = BARANGAYS[barangayIndex];
      const level = weights[Math.floor(random() * weights.length)];
      const rain = { NORMAL: yellow * 0.4, YELLOW: (yellow + orange) / 2, ORANGE: (orange + red) / 2, RED: red * 1.15 }[level];
      const rain24 = Math.round((rain + random() * 8) * 10) / 10;
      const hourly = Math.round((rain24 / 6 + random() * 3) * 10) / 10;
      const discharge = Math.round((60 + random() * 150) * 10) / 10;
      const manual = i % 4 === 0;
      const issuedBy = manual ? (barangayIndex < 20 ? 26 + barangayIndex : 46 + (i % 20)) : null;
      const when = new Date(Date.now() - (SEED_COUNTS.advisories - i) * 7 * 60 * 60 * 1000);
      const reasons = level === 'NORMAL'
        ? ['rainfall and river levels are below all thresholds']
        : [`24-hour rainfall ${rain24.toFixed(1)} mm reached the ${level} threshold`];
      insertAdvisory.run(
        generateReferenceCode(when), barangayIndex + 1, level, rain24, hourly, discharge,
        buildAdvisoryMessage(`${name}, ${town}`, level, reasons),
        manual ? 'manual' : 'auto', issuedBy, sqlTime(when)
      );
    }

    // Flood reports from residents (user ids 1-25) about their own barangay.
    const insertReport = db.prepare(`INSERT INTO flood_reports (barangay_id, user_id, water_level, description, status,
      verified_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
    const waterLevels = ['ankle', 'knee', 'waist', 'chest'];
    const statuses = ['pending', 'verified', 'verified', 'dismissed'];
    for (let i = 0; i < SEED_COUNTS.reports; i++) {
      const userId = (i % SEED_COUNTS.residents) + 1;
      const barangayId = users[userId - 1].barangay_id;
      const status = statuses[Math.floor(random() * statuses.length)];
      const verifier = status === 'pending' ? null : (barangayId <= 20 ? 25 + barangayId : 46);
      const when = sqlTime(new Date(Date.now() - (SEED_COUNTS.reports - i) * 9 * 60 * 60 * 1000));
      insertReport.run(barangayId, userId, waterLevels[Math.floor(random() * 4)],
        REPORT_TEXTS[i % REPORT_TEXTS.length], status, verifier, when, when);
    }
  });

  return {
    barangays: BARANGAYS.length,
    users: users.length,
    advisories: SEED_COUNTS.advisories,
    reports: SEED_COUNTS.reports,
    levels: LEVELS
  };
}

export async function seedIfEmpty() {
  const { n } = getDb().prepare('SELECT COUNT(*) AS n FROM users').get();
  if (n > 0) return false;
  await seedDatabase({ reset: true });
  return true;
}

// Run directly: node src/db/seed.js
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  seedDatabase()
    .then((totals) => {
      console.log('Seed complete:', totals);
      console.log(`Sample login password for every seeded account: ${SAMPLE_PASSWORD}`);
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exitCode = 1;
    })
    .finally(() => closeDb());
}
