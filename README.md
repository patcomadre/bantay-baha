# BantayBaha: Weather and Flood Advisory Dashboard

Flood advisories for low-lying Pangasinan barangays, computed from free Open-Meteo rainfall and river forecasts and each barangay's own thresholds.

**Live URL:** https://bantay-baha-v0mh.onrender.com (free plan: the first visit after a quiet period takes about a minute to wake up)
**Case study:** ELEC3 CS-27 · Pangasinan State University · BSIT IV · 1st Semester, SY 2026-2027
**Architecture page:** [`/architecture`](docs/architecture.html) · **AI slop comparison:** `/compare`

---

## 1. Project title and description

**BantayBaha** ("flood watch") is a Node.js + Express web system that pulls hourly rain and river-discharge forecasts from Open-Meteo, compares them with rainfall thresholds that MDRRMO sets for each barangay, and publishes a color-coded advisory level (Normal, Yellow, Orange, Red) with an advisory history, charts, a map and resident flood reports.

## 2. Problem statement, objectives and intended users

**Problem.** Residents of low-lying Pangasinan towns (Dagupan, Calasiao, Binmaley, Lingayen, Bayambang and others) get weather warnings late and from scattered sources: radio, Facebook pages, group chats. Warnings are province-wide, while flooding depends on the barangay: Pantal in Dagupan floods at much less rain than a Poblacion on higher ground.

**Objectives**

1. Fetch rainfall and river-discharge forecasts automatically from a free public API (Open-Meteo), with caching and safe failure.
2. Let MDRRMO set rainfall thresholds **per barangay** and compute an advisory level from them.
3. Keep an advisory history (automatic and manual) that officials can filter, chart and export to CSV.
4. Let residents send ground flood reports that barangay officials verify.
5. Show it all on one dashboard that works on a phone.

**Intended users**

| Role | Can do |
|---|---|
| Resident | View the advisory board, map and forecast; sign up; send, edit and delete own flood reports |
| Barangay official | Everything a resident can, plus issue/edit advisories for own barangay, verify or dismiss reports in own barangay, export CSV |
| MDRRMO staff | Run automatic evaluation, issue/edit/delete any advisory, manage barangays and thresholds, manage user accounts |

## 3. Features

| Feature | Where |
|---|---|
| Public advisory board: totals per level, Leaflet map colored by level, searchable barangay list, latest advisories | `/` |
| Forecast and level per barangay: big level card with reasons, hourly rain + probability chart, 3-day totals, 7-day river discharge chart vs. safe level, "from cache / stale" notice | Dashboard → Forecast |
| Rainfall threshold rules per barangay: yellow/orange/red mm per 24 h + river safe level, validated to increase | Dashboard → Barangays (MDRRMO) |
| Advisory levels: highest of (24-h rain vs. thresholds, PAGASA hourly intensity, river discharge) | `src/services/advisoryRules.js` |
| Automatic evaluation of all barangays (button or every 60 min) that records an advisory only when the level changes | Dashboard → Advisory history |
| Advisory history: stacked chart per day, filters, view/edit/delete, manual advisories, CSV export | Dashboard → Advisory history |
| Caching of API results in SQLite (30 min), stale-copy fallback when Open-Meteo is down | `src/services/weatherService.js` |
| Flood reports: create, edit while pending, verify/dismiss, delete | Dashboard → Flood reports |
| User management with role counts | Dashboard → Users (MDRRMO) |
| Navy sidebar layout with a light content area, phone layout, keyboard-friendly dialogs | everywhere |

Screenshots:

| Desktop | Phone |
|---|---|
| ![Advisory board on desktop](public/img/compare/engineered-desktop.png) | ![Advisory board on phone](public/img/compare/engineered-phone.png) |

Dashboard logged in as MDRRMO staff (Dec 11, 2026, real Open-Meteo data during the dry season, so every barangay is NORMAL; the colored history comes from the seeded sample data):

| Log in | Dashboard overview |
|---|---|
| ![Log in page: email or username, password, remember me](docs/screenshots/login.png) | ![Dashboard overview: level tiles, map, barangay list, active advisories](docs/screenshots/dashboard-overview.png) |
| **Forecast & level** | **Advisory history** |
| ![Forecast tab with hourly rain and 7-day river discharge charts](docs/screenshots/dashboard-forecast.png) | ![Advisory history with advisories per day chart](docs/screenshots/dashboard-advisory-history.png) |
| **Flood reports** | **Barangays & thresholds** |
| ![Flood reports list and report form](docs/screenshots/dashboard-flood-reports.png) | ![Barangays with their rainfall and river thresholds](docs/screenshots/dashboard-barangays.png) |

## 4. Tech stack

| Part | Choice |
|---|---|
| Language / runtime | JavaScript, **Node.js 22.13+** (tested on 22.19.0), ES Modules (`"type": "module"`) |
| Framework | Express 5 |
| Database | SQLite through Node's built-in `node:sqlite` (no native package to compile) |
| Frontend | HTML, CSS (hand-written, light theme), vanilla JS modules, **Chart.js 4.4.1**, **Leaflet 1.9.4** + OpenStreetMap tiles |
| npm packages | `express`, `helmet`, `cors` · dev: `eslint`, `@eslint/js`, `globals` |
| Built-in modules | `node:crypto`, `node:fs`, `node:path`, `node:events`, `node:url`, `node:util`, `node:sqlite`, `node:test`, `node:assert`, `node:child_process` |
| Testing | Node.js built-in test runner (`node --test`) with `mock.method()` for Open-Meteo |
| Hosting | Render free web service (`render.yaml`) |

> The case brief suggested Tailwind and Jest + Supertest. The ELEC3 requirements (section 4) require the **Node.js built-in test runner**, so tests use `node:test` and `fetch` against the app on a test port instead of Jest/Supertest. We used plain CSS instead of the Tailwind play CDN because the CDN compiles CSS in the browser and is not meant for production (see section 14).

## 5. System architecture

Full page: [`docs/architecture.html`](docs/architecture.html), also served at **`/architecture`** in the running system.

```
Users (Resident · Barangay official · MDRRMO · Guest)
        │ HTTPS
Hosting: Render free web service · CDNs (Chart.js, Leaflet, fonts, OSM tiles)
        │ HTML/CSS/JS
Frontend: public/index.html · login.html · dashboard.html · compare.html
        │ fetch('/api/...') JSON + Bearer token
Backend: helmet → cors → express.json → requestLogger → authenticate → routes → controllers → services → errorHandler
        │ SQL (node:sqlite)                  │ HTTPS JSON (5 s timeout, cached)
Data: barangays · users · advisories ·      External: Open-Meteo Forecast API
      flood_reports · api_cache · logs/               Open-Meteo Flood API
```

Folder layout:

```
src/
  server.js            starts the app, auto-seeds an empty DB, schedules auto-evaluation
  app.js               Express app: middleware, routes, static pages, error handler
  config.js            reads process.env with defaults
  routes/              one file per resource
  controllers/         request handling + validation + role checks
  services/            advisoryRules (pure logic), weatherService (Open-Meteo), advisoryService, authService, events
  models/              SQL for each table
  middleware/          requestLogger, auth (authenticate/requireAuth/requireRole), errorHandler
  db/                  database.js (schema), seed.js, seedData.js
  utils/               validators, csv, httpError, fileLogger
public/                pages, css, js (api client, panels), img
test/                  *.test.js (node:test)
docs/                  architecture.html, api.http, test-results.txt, slop-test-results.txt
ai-slop/               unreviewed AI version, kept only for the comparison (never deployed)
```

## 6. Course topics map

| Syllabus topic | File → function (where it is used) |
|---|---|
| JS fundamentals: variables, constants, types, operators, conditionals, loops, arrays, objects | `src/services/advisoryRules.js` → `levelFromRainfall()`, `levelFromHourly()` (if/else chains, `>=`), `summarizeHourly()` (`for…of` loop, running total, peak), `LEVELS` / `HOURLY_BANDS` constants; `src/db/seed.js` → `buildUsers()` (`for` loop, objects) |
| Functions and methods: parameters, return values, arrow functions, string/array/object methods | `advisoryRules.js` → `maxLevel()` (`reduce`), `countByLevel()` (`Object.fromEntries`, `forEach`), `buildAdvisoryMessage()` (template strings, `join`); `utils/validators.js` → `pickDefined()` (`Object.entries().filter()`), `requireEmail()` (`trim`, `toLowerCase`) |
| Callback functions | Array callbacks everywhere (`map`, `filter`, `forEach`); **Node callback API** `fs.appendFile(file, data, cb)` in `src/utils/fileLogger.js` → `writeLog()`; **EventEmitter listeners** in `src/services/events.js` (`advisoryEvents.on('advisory:issued', cb)`) and `res.on('finish', cb)` in `middleware/requestLogger.js`; browser `addEventListener` in `public/js/*` |
| Sync vs async, blocking vs non-blocking | **Async:** Open-Meteo calls in `weatherService.js → getForecast()`, password hashing `authService.js → hashPassword()` (scrypt runs off the main thread), `fs.appendFile` for logs. **Sync helper:** `advisoryRules.js → computeAdvisoryLevel()` (pure CPU, microseconds). `fs.mkdirSync` runs once at start-up, never per request. `node:sqlite` is synchronous but each query takes < 1 ms on a local file; models still expose `async` functions (see comment in `db/database.js`). |
| Promises: `.then/.catch/.finally` and async/await | `.then().catch().finally()` chains: `weatherService.js → getRiverDischarge()`, `src/server.js` (seed on boot), `src/db/seed.js` (CLI run), `public/js/login.js` (barangay list). `Promise.all` in `advisoryService.js → assessBarangay()`, `Promise.allSettled` in `evaluateAllBarangays()`. Everything else uses async/await. |
| Error handling: throw, try/catch/finally, async errors | `utils/httpError.js → HttpError`; validators `throw badRequest()`; `weatherService.js → fetchJson()` (try/catch around fetch, throws `WeatherApiError`), `cached()` (catch → stale fallback); `controllers/weatherController.js → forBarangay()` (try/catch/finally); `db/database.js → transaction()` (rollback); **one error-handling middleware** `middleware/errorHandler.js → errorHandler()` returns `{ "error": "..." }` |
| Modules: ES Modules + CommonJS awareness | `"type": "module"`, `import/export` in every file; `export default router` in routes, named exports in services. CommonJS shown only in `ai-slop/server-slop.js` (`require`) as the contrast. |
| npm and package.json | `package.json`: `dependencies` (express, helmet, cors), `devDependencies` (eslint…), scripts `prestart`, `start`, `dev`, `test`, `seed`, `test:slop`, `lint` |
| Built-in modules: fs, path, events, crypto, url | `fs` + `path` → `utils/fileLogger.js`, `db/database.js`; `crypto` → `services/authService.js` (`scrypt`, `randomBytes`, `createHmac`, `timingSafeEqual`, reference codes); `events` → `services/events.js`; `url` → `config.js` (`fileURLToPath`), `weatherService.js` (`URL`, `URLSearchParams`); `util.promisify` → `authService.js`; CSV export → `utils/csv.js` + `advisoryController.exportCsv()` |
| Web server, HTTP methods, REST, JSON | `src/app.js` + `src/routes/*` — GET/POST/PUT/DELETE under `/api` (section 7) |
| Middleware: built-in, custom, third-party, error-handling | `src/app.js → createApp()`: `express.json()` (built-in), `helmet()` + `cors()` (third-party), `requestLogger` + `authenticate` + `requireRole()` (custom), `errorHandler` (error-handling) |
| Git and GitHub | This repository: feature branches, pull requests, contributors (section 16) |

## 7. RESTful API

Base path `/api`. JSON in, JSON out. Errors always look like `{ "error": "message" }`.
Auth: send `Authorization: Bearer <token>` (token from login/register, valid 12 hours).
Status codes used: 200, 201, 204, 400, 401, 403, 404, 409, 500, 503.
A ready-to-run request file is in [`docs/api.http`](docs/api.http) (VS Code REST Client) — the same requests work in Postman.

| Method | Path | Description | Request body | Sample response | Role |
|---|---|---|---|---|---|
| GET | `/api/health` | Server status | — | `{ "status": "ok", "time": "...", "uptimeSeconds": 12 }` | Public |
| POST | `/api/auth/register` | Create a resident account | `{ fullName, email, password, barangayId, phone? }` | `201 { token, user }` · 400 invalid · 409 email used | Public |
| POST | `/api/auth/login` | Log in (email, or username = part before @) | `{ email, password }` | `200 { token, user }` · 401 wrong | Public |
| GET | `/api/auth/me` | Current user | — | `{ user: { id, full_name, role, barangay_id, ... } }` | Logged in |
| GET | `/api/barangays` | All barangays with thresholds and `current_level` | — | `{ barangays: [ { id, name, municipality, yellow_mm, ..., current_level } ] }` | Public |
| GET | `/api/barangays/:id` | One barangay | — | `{ barangay }` · 404 | Public |
| POST | `/api/barangays` | Add barangay | `{ name, municipality, latitude, longitude, yellowMm, orangeMm, redMm, dischargeThreshold, elevationM?, population? }` | `201 { barangay }` · 400 | MDRRMO |
| PUT | `/api/barangays/:id` | Update fields/thresholds (must stay yellow < orange < red) | any of the fields above | `{ barangay }` · 400 · 404 | MDRRMO |
| DELETE | `/api/barangays/:id` | Delete barangay | — | `204` · 409 if users still belong to it | MDRRMO |
| GET | `/api/weather/:barangayId` | Live forecast (cached) and computed level | — | `{ level: "ORANGE", reasons: [...], rain24h, maxHourly, riverDischarge, hourly: [...], daily, river, source: { cached, stale } }` · 503 if Open-Meteo is down and nothing is cached | Public |
| GET | `/api/advisories` | History. Query: `barangayId, level, source, limit, offset` | — | `{ advisories: [...], totals: { NORMAL, YELLOW, ORANGE, RED } }` | Public |
| GET | `/api/advisories/stats?days=14` | Daily counts per level (chart) | — | `{ days, daily: [ { day, level, total } ] }` | Public |
| GET | `/api/advisories/:id` | One advisory | — | `{ advisory }` · 404 | Public |
| GET | `/api/advisories/export.csv` | CSV download (same filters) | — | `text/csv` file | Official, MDRRMO |
| POST | `/api/advisories` | Issue manual advisory | `{ barangayId, level, message? }` | `201 { advisory: { reference_code: "ADV-20261208-3F9A1C", ... } }` · 403 other barangay | Official (own barangay), MDRRMO |
| PUT | `/api/advisories/:id` | Edit level/message | `{ level?, message? }` | `{ advisory }` · 400 · 404 | Official (own barangay), MDRRMO |
| DELETE | `/api/advisories/:id` | Delete advisory | — | `204` · 404 | MDRRMO |
| POST | `/api/advisories/evaluate` | Evaluate every barangay now | — | `{ evaluated: 24, issued: 3, failed: 0, changes: [...], errors: [] }` | MDRRMO |
| GET | `/api/reports` | Reports I may see (resident: own · official: own barangay · MDRRMO: all). Query: `status, barangayId` | — | `{ reports: [...] }` | Logged in |
| GET | `/api/reports/:id` | One report | — | `{ report }` · 404 | Owner, official of that barangay, MDRRMO |
| POST | `/api/reports` | Send flood report | `{ waterLevel: "ankle"\|"knee"\|"waist"\|"chest", description, barangayId? }` | `201 { report }` · 400 | Logged in |
| PUT | `/api/reports/:id` | Owner edits while pending; staff set status | `{ waterLevel?, description? }` or `{ status: "verified"\|"dismissed"\|"pending" }` | `{ report }` · 403 · 409 already reviewed | Owner / official / MDRRMO |
| DELETE | `/api/reports/:id` | Delete report | — | `204` · 403 · 404 | Owner, MDRRMO |
| GET | `/api/users?role=` | Users + counts per role | — | `{ users: [...], counts: [ { role, total } ] }` | MDRRMO |
| GET | `/api/users/:id` | One user | — | `{ user }` · 404 | MDRRMO |
| POST | `/api/users` | Create any role | `{ fullName, email, password, role, barangayId?, phone? }` | `201 { user }` · 400 · 409 | MDRRMO |
| PUT | `/api/users/:id` | Update user | `{ fullName?, role?, barangayId?, phone?, password? }` | `{ user }` | MDRRMO |
| DELETE | `/api/users/:id` | Delete user | — | `204` · 409 deleting yourself | MDRRMO |

## 8. External APIs

| API | Link | Used for | Key needed |
|---|---|---|---|
| Open-Meteo Forecast API | https://open-meteo.com/en/docs | Hourly precipitation and precipitation probability (next 72 h), daily rain totals, Asia/Manila time zone | No |
| Open-Meteo Flood API | https://open-meteo.com/en/docs/flood-api | Daily river discharge (m³/s) for 7 days, from GloFAS | No |
| OpenStreetMap tiles (via Leaflet) | https://www.openstreetmap.org/copyright | Base map on the advisory board | No |

Rules we follow: the browser never calls Open-Meteo (it calls `/api/weather/:id`); every call has a 5-second `AbortSignal.timeout`; non-200 and 429 responses become a friendly 503 message; results are cached in the `api_cache` table for `CACHE_TTL_MINUTES` (30) to stay far below Open-Meteo's free limit (10,000 calls/day, non-commercial use); if the API fails after the cache expired, the old copy is shown and marked "stale". Open-Meteo data is CC BY 4.0 and credited in the page footer.

**Payments:** none. BantayBaha collects no money, so no payment provider is used (rubric criterion 5 is then scored on the external API only).

## 9. Installation and run

Requirements: Node.js **22.13 or newer** (`node -v`), Git.

```powershell
git clone https://github.com/<owner>/bantay-baha.git
cd bantay-baha
copy .env.example .env
npm start
```

`npm start` runs `prestart` (`npm install`) first, then `node src/server.js`. Open http://localhost:3000. The first start creates `data/bantaybaha.db` and loads the sample data automatically.

Development with auto-restart on save:

```powershell
npm run dev
```

Other scripts: `npm test` (all tests), `npm run seed` (reset sample data), `npm run test:slop` (our tests against the AI slop version), `npm run lint`.

> Node prints `ExperimentalWarning: SQLite is an experimental feature` on start. That is expected: `node:sqlite` is built into Node 22 and works without extra packages.
> `npm run dev` uses `--env-file-if-exists=.env` (same as `--env-file=.env`, but it still starts if you forgot to copy `.env`).

## 10. Environment variables

Matches [`.env.example`](.env.example). Never commit `.env`.

| Variable | Example | Purpose |
|---|---|---|
| `PORT` | `3000` | HTTP port (Render sets its own) |
| `NODE_ENV` | `development` | `production` hides internal error details |
| `SESSION_SECRET` | long random string | Signs login tokens (HMAC-SHA256). If empty, a random one is made at start (logins reset on restart) |
| `DB_PATH` | `data/bantaybaha.db` | SQLite file (`:memory:` for a throwaway DB) |
| `CACHE_TTL_MINUTES` | `30` | How long Open-Meteo responses are reused |
| `AUTO_EVALUATE_MINUTES` | `60` | Automatic evaluation interval; `0` turns it off |
| `OPEN_METEO_FORECAST_URL` | `https://api.open-meteo.com/v1/forecast` | Forecast endpoint |
| `OPEN_METEO_FLOOD_URL` | `https://flood-api.open-meteo.com/v1/flood` | Flood endpoint |

## 11. Database setup and sample data

Schema (in `src/db/database.js`):

```
barangays (id PK, name, municipality, latitude, longitude, elevation_m, population,
           yellow_mm, orange_mm, red_mm, discharge_threshold, created_at, updated_at)
users (id PK, full_name, email UNIQUE, password_hash, role CHECK resident|official|mdrrmo,
       barangay_id FK→barangays, phone, created_at)
advisories (id PK, reference_code UNIQUE, barangay_id FK→barangays, level CHECK NORMAL|YELLOW|ORANGE|RED,
            rain_24h_mm, max_hourly_mm, river_discharge, message, source CHECK auto|manual,
            issued_by FK→users, created_at)
flood_reports (id PK, barangay_id FK→barangays, user_id FK→users, water_level CHECK ankle|knee|waist|chest,
               description, status CHECK pending|verified|dismissed, verified_by FK→users, created_at, updated_at)
api_cache (cache_key PK, payload JSON, fetched_at)
```

```
barangays 1───* users          barangays 1───* advisories *───0..1 users (issued_by)
barangays 1───* flood_reports *───1 users (reporter), *───0..1 users (verified_by)
```

Load or reset the sample data:

```powershell
npm run seed
```

The server also seeds automatically when the database is empty (needed on Render's free plan, which has no permanent disk).

| Role / table | Sample rows |
|---|---|
| Residents | 25 |
| Barangay officials | 20 (one per barangay 1–20) |
| MDRRMO staff | 20 |
| barangays | 24 (Dagupan, Calasiao, Binmaley, Lingayen, Bayambang, Santa Barbara, Mangaldan, San Carlos, Bugallon, Urbiztondo, Alcala, Bautista) |
| advisories | 48 (last 14 days, auto and manual) + new ones from evaluation |
| flood_reports | 30 |

All people, emails and phone numbers are made up. Every password is stored as a scrypt hash.

**Data sources and assumptions.** The 24 barangays are sample data for the demo, not an official list:

| Data | Where it comes from |
|---|---|
| Barangay and town names | Real places in low-lying Pangasinan towns, picked as examples of flood-prone areas; not checked against an official flood-hazard list |
| Latitude and longitude | Approximate (near the right town, not the exact barangay center) |
| Elevation and population | Estimated sample values, not from the PSA census or a survey |
| Rainfall thresholds (yellow/orange/red mm per 24 h) and river safe level | Sample values: lower-lying barangays get lower thresholds. In real use MDRRMO sets them on the Barangays page |
| Hourly rain bands (7.5 / 15 / 30 mm per hour) | Based on PAGASA rainfall warning levels |
| Rain and river forecasts | Real, live from the Open-Meteo Forecast and Flood APIs |

For real data: PSA 2020 Census (population), Project NOAH or HazardHunterPH (flood-prone areas), and thresholds from the Pangasinan PDRRMO / town MDRRMOs. MDRRMO staff can add or edit barangays without code changes.

**Test login accounts (test accounts only)** — password for all: `Baha2026!`

| Role | Email |
|---|---|
| Resident (Pantal, Dagupan) | `resident01@bantaybaha.test` … `resident25@bantaybaha.test` |
| Barangay official (barangay 1 = Pantal) | `official01@bantaybaha.test` … `official20@bantaybaha.test` |
| MDRRMO staff | `mdrrmo01@bantaybaha.test` … `mdrrmo20@bantaybaha.test` |

## 12. Testing

```powershell
npm test
```

**98 tests, 0 failing** (output saved in [`docs/test-results.txt`](docs/test-results.txt)). No test needs the internet: Open-Meteo is replaced with `mock.method(globalThis, 'fetch', ...)`.

| File | Covers |
|---|---|
| `test/advisoryRules.test.js` | Every business-rule function with a positive, negative and boundary case (`levelFromRainfall`, `levelFromHourly`, `levelFromDischarge`, `validateThresholds`, `computeAdvisoryLevel`, `summarizeHourly`, `buildAdvisoryMessage`, `countByLevel`, `maxLevel`) |
| `test/utils.test.js` | Validators and CSV escaping |
| `test/authService.test.js` | Resolved Promises (scrypt hash/verify), token tampering and expiry |
| `test/weatherService.test.js` | Mocked Open-Meteo: success, HTTP 500, 429, timeout, network down (rejected Promises), cache hit, stale fallback, bad JSON shape, `.then/.catch/.finally` path |
| `test/api.test.js` | Starts the app on a random port with an in-memory DB and calls every resource with `fetch`: 200/201/204, 400, 401, 403, 404, 409, 503 |

To save the output again: `node --test --test-reporter=spec > docs/test-results.txt`

`npm test` on Node 22.19 (Windows): 98 tests, 22 suites, all passing.

![npm test output: 98 pass, 0 fail](docs/screenshots/npm-test.png)

## 13. Deployment

Platform: **Render** (free web service).

1. Push the repository to GitHub.
2. On https://render.com: **New → Blueprint**, pick the repository. `render.yaml` sets: runtime Node, build `npm install`, start `npm start`, health check `/api/health`, `NODE_VERSION 22.19.0`, a generated `SESSION_SECRET`, and the other variables from `.env.example`.
   (Or **New → Web Service**: Build `npm install`, Start `npm start`, then add every variable from `.env.example` under Environment.)
3. Wait for "Live", open the URL, log in with a test account, run **Advisory history → Run automatic evaluation** to check the external API on the live site.
4. Put the URL at the top of this README, in the repository's About box and in the sign-up sheet.

Deployed at **https://bantay-baha-v0mh.onrender.com** (Render Blueprint `bantay-baha`, branch `main`). After changing `main`, open the service on Render and press **Manual Deploy → Deploy latest commit**.

Free-tier limits we planned for:

- The service **sleeps after 15 minutes** without traffic and takes about a minute to wake: open the URL a few minutes before presenting.
- **No permanent disk**: the SQLite file is wiped on every redeploy/restart, so `src/server.js` re-seeds an empty database automatically. Accounts created during a demo disappear after a restart.
- The auto-evaluation timer only runs while the service is awake.

## 14. AI slop vs. engineered comparison

The unreviewed AI output is kept in [`ai-slop/`](ai-slop/) (never deployed). The comparison page is at **`/compare`**.

| Before (AI slop, desktop) | After (engineered, desktop) |
|---|---|
| ![slop](public/img/compare/slop-desktop.png) | ![engineered](public/img/compare/engineered-desktop.png) |

| Before (phone) | After (phone) |
|---|---|
| ![slop phone](public/img/compare/slop-phone.png) | ![engineered phone](public/img/compare/engineered-phone.png) |

**Feature compared:** computing the advisory level (`ai-slop/advisoryRules.js` vs. `src/services/advisoryRules.js`).
**Proof with tests:** the same file `test/advisoryRules.test.js` passes **23/23** on our version and **4/23** on the slop version (`npm run test:slop`, saved in [`docs/slop-test-results.txt`](docs/slop-test-results.txt)).

| Area | AI slop | Engineered |
|---|---|---|
| Code structure | One HTML file and one route file, logic mixed with UI | routes / controllers / services / models / middleware / utils, ES Modules |
| Readability | `var`, magic numbers, vague names | Named constants (`LEVELS`, `HOURLY_BANDS`), small functions, comments that explain why |
| Validation | None on client or server; negative rain accepted | Every POST/PUT validated on the server; instant field messages in the browser |
| Error handling | Crashes if Open-Meteo is down | 5 s timeout, friendly 503, stale cache fallback, one JSON error format |
| Security | Hard-coded "API key", no login or roles | scrypt hashes, signed tokens, role checks, helmet CSP, secrets in `.env` |
| Accessibility | White text on bright gradient, emoji headings, no labels | Labels on every field, focus rings, live regions, level shown as color **and** text, high-contrast text on light cards |
| Responsiveness | Fixed 1400 px width, cut off on phones | Fluid grid, tables turn into cards on phones |
| Performance | Tailwind play CDN compiles CSS in the browser; API called on every request | Static CSS; Open-Meteo cached 30 min in SQLite |
| Tests | None; fails 19 of our 23 rule tests | 98 tests incl. mocked external API and endpoints |
| Documentation | None | This README, architecture page, endpoint table, `docs/api.http` |

## 15. AI usage disclosure

| Tool | Used for |
|---|---|
| Claude Code (Anthropic) | Generating the first version of the code, tests, architecture page and this README from our case brief and the ELEC3 requirements; we then reviewed, ran and tested it |
| Claude Code (Anthropic), UI redesign | Building the navy-sidebar layout, dashboard overview and login page from our own design mockups (the photo art is cropped from those mockups), and adding username login; we checked it on desktop and phone |
| Single-prompt AI output | The intentionally unreviewed "AI slop" version in `ai-slop/` |

Every member reviewed the code and can explain it without AI help (see the practice questions in the ELEC3 guide, section 14).

## 16. Contributors

| Name | GitHub username | Role |
|---|---|---|
| John Patrick Comadre | [`@patcomadre`](https://github.com/patcomadre) | Backend: API, database, seed, auth |
| Rizalyn Cantong | [`@rizalyncantong5-cloud`](https://github.com/rizalyncantong5-cloud) | External API + advisory rules + tests |
| Maricar Vinluan | [`@maricarvinluan`](https://github.com/maricarvinluan) | Frontend: dashboard, charts, map, architecture/compare pages, deployment |
