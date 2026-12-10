# BantayBaha — Defense guide (para sa group)

Basahin ito ng **lahat** ng members. Sa Q&A, kahit sino puwedeng tanungin tungkol sa kahit anong part.

Live URL: https://bantay-baha-v0mh.onrender.com · Repo: https://github.com/patcomadre/bantay-baha
Group 2, ELEC3-A. Presentations: Wed Dec 9 to Sat Dec 12 (Fri at Sat ay online). Tingnan ang Presentation tab ng sign-up sheet para sa araw at oras ninyo.

## Hatian sa presentation (target: 13 minutes)

Bawat isa ang nagpe-present ng part na siya ang gumawa (kasama ito sa individual score). Ilagay ang pangalan sa slide ng bawat part.

| Min | Part | Sino | Ipapakita |
|---|---|---|---|
| 1.5 | Problem, users, objectives | **John** | README section 2: late at kalat-kalat na babala; Residents, Barangay officials, MDRRMO |
| 2 | Architecture page | **Maricar** | `/architecture`: status legend, 6 layers at connectors, deployment pipeline, runtime flows A at B, "not built yet" |
| 3 | Live demo, bahagi 1: users at validation | **Maricar** | Demo script A at B sa ibaba |
| 2 | Live demo, bahagi 2: external API at advisory | **Rizalyn** | Demo script C sa ibaba |
| 1.5 | `npm test` + `npm start` / `npm run dev` | **Rizalyn** at **John** | Rizalyn: `npm test` (98 pass), isang mocked test. John: `npm start`, buksan ang localhost:3000 |
| 1.5 | AI slop vs engineered | **Rizalyn** | `/compare` at `npm run test:slop` (4 pass, 19 fail) |
| 1.5 | RESTful API, GitHub at README | **John** | README section 7 (endpoint table), isang endpoint sa browser (`/api/barangays`), Insights → Contributors, PR #1 #2 #3 |

## Demo script (sundan nang eksakto)

Password ng lahat ng sample account: `Baha2026!` (nakalista rin sa login page).

**A. Bagong user on the spot (Maricar)**
1. Buksan ang live URL → ipakita ang advisory board at mapa.
2. **Log in** → tab na **Create resident account**.
3. Sadyang magkamali muna: maling email → "Enter a valid email address". Password na `abc` → "Password needs 8+ characters with letters and numbers". (Sinusuri rin ito ng server: `validators.js`, kaya hindi ito malulusutan kahit lampasan ang browser.)
4. Tamang data → **Create account** → nasa Dashboard na bilang bagong resident.
5. **Flood reports** → Send a flood report: water level at description (10+ characters) → Send report.
6. I-edit ang report (puwede habang *pending* pa) → i-delete ito.

**B. Sample users ng bawat role (Maricar)**
1. Log out → `resident01@bantaybaha.test`: sariling reports lang ang nakikita.
2. Log out → `official01@bantaybaha.test` (Pantal): i-**Verify** ang isang pending report; **Issue advisory** para sa Pantal.
3. Log out → `mdrrmo01@bantaybaha.test`: **Users** tab (20+ bawat role).

**C. External API at advisory (Rizalyn, naka-log in pa bilang mdrrmo01)**
1. **Forecast & level** → pumili ng barangay (hal. Bonuan Gueset): hourly rain, 7-day river discharge, 3-day totals. Ituro ang "Source: Open-Meteo · fetched … (from cache)".
2. **Advisory history** → **Run automatic evaluation** → basahin ang popup (24 evaluated, 0 failed).
3. **Barangays & thresholds** → Edit → gawing mas mababa ang Orange kaysa Yellow → lalabas ang "Thresholds must increase: 0 < yellow < orange < red". I-cancel.

## Bago mag-present (checklist)

- [ ] 5–10 minuto bago: buksan ang live URL (mga 1 minuto bago magising ang free plan).
- [ ] Mag-log in bilang `mdrrmo01` → **Run automatic evaluation**, para "ngayon" ang level ng bawat barangay.
- [ ] Sa laptop na gagamitin: `git pull`, at dapat Node 22.13+ ang `node -v`. Patakbuhin muna ang `npm test` at `npm start` para siguradong gumagana.
- [ ] Kung online (Fri/Sat): subukan muna ang screen share, at isara ang ibang tabs at notifications.
- [ ] Nakabukas na sa tabs: live URL, `/architecture`, `/compare`, GitHub repo, at VS Code sa project folder.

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
- **Bakit walang bagong row pagpindot ng Run automatic evaluation?** Nagre-record lang ng advisory kapag nagbago ang level (`evaluateAndRecord()`), para hindi mapuno ng paulit-ulit na NORMAL ang history.
- **Bakit lahat NORMAL ngayon?** Totoong forecast ito mula Open-Meteo, at tag-araw ngayon sa Pangasinan. Ang mga YELLOW, ORANGE at RED sa history ay galing sa sample data (seed).
- **May bug ba kayong nahanap?** Oo. Hindi lumalabas ang 7-day river chart, kasi `river.data?.data` ang binabasa sa `advisoryService.js → assessBarangay()`, na laging `undefined`. Inayos ito at dinagdagan ng test sa `api.test.js` ("dry forecast gives NORMAL") na bumabagsak kapag wala ang fix. Commit `b381519`.
- **Paano ina-update ang live site?** I-push sa `main`, tapos sa Render: **Manual Deploy → Deploy latest commit**. Nire-reseed ang database pagkatapos.
- **Ano ang ginawa ng AI at ano ang ginawa ninyo?** Sagutin nang tapat, gaya ng nakasulat sa README section 15. Ang mahalaga: kaya ninyong ipaliwanag at buksan ang bawat file nang walang tulong.
- **Bakit sabay-sabay ang petsa ng commits?** Sagutin nang tapat kung paano ninyo ginawa ang project. Huwag mag-imbento.

## Ano ang dapat kabisado ng bawat isa (turuan ang isa't isa)

Kahit sino ay puwedeng tanungin tungkol sa kahit anong part, at 2 puntos ang bawas sa group sa bawat maling sagot o walang sagot. Bawat isa ay dapat kayang ipaliwanag nang 1 minuto, at buksan ang file, ang mga ito:

| Paksa | Files na bubuksan | Pinaka-nakakaalam (siya ang magtuturo) |
|---|---|---|
| Database tables, seed, auto-seed sa Render | `src/db/database.js`, `seed.js`, `server.js` | John |
| Login, token, password hashing, roles | `authService.js`, `middleware/auth.js` | John |
| REST endpoints, validation, status codes, error handler | `routes/`, `controllers/`, `utils/validators.js`, `middleware/errorHandler.js` | John |
| Open-Meteo, timeout, cache, stale fallback | `services/weatherService.js` | Rizalyn |
| Advisory rules (3 signals) at evaluation | `services/advisoryRules.js`, `advisoryService.js` | Rizalyn |
| Tests at mocks | `test/*.test.js` | Rizalyn |
| AI slop | `ai-slop/`, `/compare` | Rizalyn |
| Dashboard, charts, map, `api.js` client | `public/js/`, `public/js/panels/` | Maricar |
| Architecture page, Render deployment | `docs/architecture.html`, `render.yaml` | Maricar |

## Practice plan

1. **Turuan ang isa't isa (30–45 min):** bawat isa ay magpapaliwanag ng sariling part sa dalawa pa, habang nakabukas ang code.
2. **Buong presentation, may timer, 2 beses:** sa live URL at sa laptop na gagamitin. Dapat 10–15 minuto.
3. **Mock Q&A:** ang isa ay magtatanong mula sa "Sagot sa practice questions" at "Iba pang posibleng tanong" sa itaas, sa taong *hindi* gumawa ng part na iyon. Walang notes, walang AI, walang tulong ng kasama. Kung hindi alam, sabihin nang maikli: "Hindi ko po sigurado." Huwag manghula.
