// Entry point: prepares the database, starts the HTTP server and the auto-evaluation timer.
import { createApp } from './app.js';
import { config } from './config.js';
import { getDb } from './db/database.js';
import { seedIfEmpty } from './db/seed.js';
import { evaluateAllBarangays } from './services/advisoryService.js';

getDb();

// Free hosting (Render) has no permanent disk, so the SQLite file can be wiped on redeploy.
// Seed sample data automatically when the database is empty. (.then/.catch/.finally chain)
seedIfEmpty()
  .then((seeded) => console.log(seeded ? '[seed] empty database: sample data loaded' : '[seed] database already has data'))
  .catch((err) => console.error('[seed] failed:', err.message))
  .finally(() => {
    const app = createApp();
    app.listen(config.port, () => {
      console.log(`BantayBaha running on http://localhost:${config.port} (${config.env})`);
    });
    scheduleAutoEvaluation();
  });

function scheduleAutoEvaluation() {
  const minutes = config.autoEvaluateMinutes;
  if (!minutes || minutes <= 0) return;
  const run = async () => {
    try {
      const summary = await evaluateAllBarangays();
      console.log(`[auto-evaluate] evaluated=${summary.evaluated} issued=${summary.issued} failed=${summary.failed}`);
    } catch (err) {
      console.error('[auto-evaluate] failed:', err.message);
    }
  };
  setTimeout(run, 15_000).unref(); // first run shortly after start
  setInterval(run, minutes * 60_000).unref();
}
