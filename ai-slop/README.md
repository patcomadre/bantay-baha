# AI slop version (do NOT deploy)

This folder keeps the **unreviewed** output we got from a single short prompt, accepted as-is,
for the "AI Slop vs. engineered" comparison (ELEC3 requirements, section 8).

| File | What it is | Prompt used |
|---|---|---|
| `index.html` | First AI version of the main dashboard screen | "make a weather and flood advisory dashboard for pangasinan with charts" |
| `advisoryRules.js` | First AI version of the advisory-level feature | "write a js function that returns flood advisory level from rainfall" |
| `server-slop.js` | First AI version of the weather endpoint | "express route that gets open-meteo weather" |

It is **not** served by the real app (`src/app.js` only serves `public/`).

Run our real unit tests against the slop feature:

```powershell
npm run test:slop
```

Results are saved in `docs/slop-test-results.txt`. See the comparison table in the main README
and the `/compare` page.
