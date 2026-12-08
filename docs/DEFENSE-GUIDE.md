# BantayBaha — Defense guide (para sa group)

Basahin ito ng **lahat** ng members. Sa Q&A, kahit sino puwedeng tanungin tungkol sa kahit anong part.

## Hatian sa presentation (10–15 min)

| Min | Part | Sino | Ipapakita |
|---|---|---|---|
| 1–2 | Problem, users, objectives | Member 1 | README section 2 |
| 2 | Architecture page | Member 2 | `/architecture` — layers, pipeline, flows A at B |
| 4–5 | Live demo | Member 3 | (1) Board + map (2) Gumawa ng bagong resident sa `/login` → mag-send ng flood report → i-edit → i-delete (3) Log in `official01` → verify report, issue advisory (4) Log in `mdrrmo01` → Forecast tab (live Open-Meteo), Run automatic evaluation, Barangays → maglagay ng maling threshold (orange < yellow) para makita ang validation, Users tab (20+ per role) |
| 1–2 | `npm test` + `npm start` / `npm run dev` | Member 1 | 95 pass |
| 1–2 | AI slop vs engineered | Member 2 | `/compare`, `npm run test:slop` (4/23 pass lang) |
| 1–2 | GitHub contributors + README | Member 3 | Insights → Contributors |

Bago mag-present: buksan ang live URL 5 minutes before (natutulog ang Render free tier).

## Paano gumagana ang advisory level (dapat kabisado)

`src/services/advisoryRules.js → computeAdvisoryLevel()` — kinukuha ang **pinakamataas** sa tatlo:

1. **24-hour rain vs. thresholds ng barangay** (`levelFromRainfall`): hal. Pantal: Yellow ≥ 40 mm, Orange ≥ 70, Red ≥ 110.
2. **Pinakamalakas na isang oras** (`levelFromHourly`), PAGASA bands: Yellow ≥ 7.5 mm/h, Orange ≥ 15, Red ≥ 30.
3. **River discharge** (`levelFromDischarge`): ≥ safe level → at least Yellow; ≥ 1.5× → at least Orange. Kapag walang data (null) → hindi tumataas.

Bagong advisory record ay ginagawa lang kapag **nagbago** ang level (`advisoryService.js → evaluateAndRecord()`).

## Sagot sa practice questions

**1. Ano'ng nangyayari mula pindot ng "Send report" hanggang ma-save?**
`public/js/panels/reports.js` (submit listener, client check) → `api('/reports', POST)` sa `public/js/api.js` → server: `helmet` → `cors` → `express.json()` → `requestLogger` → `authenticate` (binabasa ang Bearer token, `verifyToken`) → `routes/reportRoutes.js` → `requireAuth` → `controllers/reportController.js → create()` (validate `waterLevel`, `description`) → `models/reportModel.js → createReport()` (INSERT) → `201 { report }`. Kapag may error, napupunta sa `middleware/errorHandler.js`.

**2. Sync vs async? Ipakita ang await at kung mag-reject.**
Async = hindi hinihintay ng buong server; habang naghihintay sa Open-Meteo, nakakasagot pa ng ibang request. Halimbawa: `weatherService.js → fetchJson()` may `await fetch(...)`. Kapag nag-reject (timeout/network), sinasalo ng `try...catch` at ginagawang `WeatherApiError` (503). Sa `cached()`, kapag may lumang cache, iyon ang ibinabalik (stale). Sync helper: `computeAdvisoryLevel()` — puro computation, microseconds lang.

**3. Anong middleware bago ang routes? Nasaan ang error handler?**
Sa `src/app.js`: `helmet` (third-party, security headers), `cors` (third-party), `express.json()` (built-in), `requestLogger` (custom), `authenticate` (custom). Sa routes: `requireAuth`/`requireRole` (custom). Huli: `notFoundHandler` at `errorHandler` (4 parameters = error-handling middleware).

**4. Status codes?**
Created → **201**. Validation fail → **400**. Walang token → **401**. Mali ang role → **403**. Not found → **404**. Duplicate email / may users pa ang barangay / reviewed na ang report → **409**. Open-Meteo down → **503**. Delete → **204**.

**5. Bakit sa server tinatawag ang external API? Ano ang nakikita kapag down?**
Para sa caching (isang call para sa lahat ng users, hindi lalampas sa free limit), para kontrolado ang timeout at error message, at kung may key man sa susunod, hindi makikita ng browser. Kapag down: lumang data na may dilaw na banner na "showing the last saved forecast", o kung wala talagang cache, error message na "Weather data for … is unavailable right now" — hindi nagka-crash ang server (may test: `api.test.js` "Open-Meteo down returns 503…").

**6. Payment?** Wala — hindi nangongolekta ng pera ang system.

**7. Paano naka-store ang password? Nasaan ang keys?**
`crypto.scrypt` na may random 16-byte salt (`authService.js → hashPassword()`), naka-save bilang `salt:hash`. Hindi kailanman ibinabalik ang `password_hash` sa API. Ang `SESSION_SECRET` ay nasa `.env` (naka-`.gitignore`) para hindi ma-commit; may `.env.example` na pangalan lang ng variables.

**8. npm start / npm run dev / npm test / prestart?**
`prestart` = kusang tumatakbo bago `start`: `npm install`. `start` = `node src/server.js`. `dev` = `node --watch` (restart kapag nag-save) + `.env`. `test` = `node --test` (hinahanap lahat ng `*.test.js`).

**9. Ipakita ang test na nagmo-mock ng external call. Bakit mock?**
`test/weatherService.test.js` → `mock.method(globalThis, 'fetch', async () => jsonResponse({}, 500))`. Para hindi umasa sa internet o sa Open-Meteo (puwedeng down o iba-iba ang ulan araw-araw), mabilis, at para ma-test ang failure path na mahirap gawin sa totoong API.

**10. Ano ang mali sa AI slop at ano ang binago?**
Gumagamit ng `>` kaya ang eksaktong 40 mm ay NORMAL pa (dapat YELLOW); tumatanggap ng negative na ulan; hindi pinapansin ang hourly intensity at river; walang validation ng thresholds; fake data at hard-coded "API key"; sira sa phone (fixed 1400 px). Ang engineered version: `>=`, validation, tatlong signals, tests (23/23 vs 4/23).

## Iba pang posibleng tanong

- **Saan ang caching?** `weatherService.js → cached()` + table `api_cache` (30 min TTL).
- **Saan ang callback API ng Node?** `utils/fileLogger.js → fs.appendFile(file, line, callback)`; EventEmitter sa `services/events.js`.
- **Saan ang `.then/.catch/.finally`?** `weatherService.js → getRiverDischarge()` at `src/server.js`.
- **Paano nalalaman ang role?** Ang token (`createToken`) ay may `sub` (user id) at `role`, naka-sign ng HMAC; `authenticate` ay kumukuha ng user sa DB; `requireRole('mdrrmo')` ang nagbabantay.
- **Bakit nawawala ang bagong account pagka-redeploy?** Walang permanent disk ang Render free plan; nire-reseed ang SQLite kapag walang laman.
- **Bakit `node:sqlite` at hindi `sqlite3`/`better-sqlite3`?** Built-in sa Node 22, walang native compile na puwedeng pumalya sa Windows o Render.
