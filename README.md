# 🐢 Carapace: Which turtle are you?

**Live at https://carapace.canutoth.workers.dev**

A 67-question personality quiz that matches you with one of **431 turtle species**: every living turtle and tortoise, the recently extinct ones, and 63 fossil species from deep time. It comes with a searchable field guide where anyone can read about each species and leave anonymous comments.

- **The quiz** runs entirely in the browser: answers map to 14 biological traits, and the closest species wins (with region and family votes as tie-breakers). Progress is saved, so it survives a closed tab.
- **The result** explains itself: shared traits, a side-by-side "shell-print" of you and your turtle, and the next five closest species. People can rate the match or say which turtle they really are, and that feedback retrains the model.
- **The field guide** lists every species with photos, field notes, a full profile for each one, search, filters and comments without an account.
- **The model** was tuned on 300 simulated personas and is checked by a simulator and a test suite. Every choice and its measurements are in [docs/DESIGN.md](docs/DESIGN.md).

## Run it locally

Needs **Node.js 22.5 or newer**. The server itself has no dependencies.

```bash
npm start                 # → http://localhost:3000   (PORT=8080 npm start to change)
npm run dev               # same, restarts when a file changes
```

Data is stored in `data/carapace.sqlite` (created automatically, not tracked by git).

## Deploy (Cloudflare Workers + D1, free plan)

The live site runs on Cloudflare: `public/` is served as static assets and `worker/index.js` runs the same api routes as the Node server against a D1 (SQLite) database. Everything is already set up in `wrangler.jsonc`, so publishing a change is:

```bash
npm install               # once, installs wrangler (dev only)
npm run cf:deploy         # applies migrations/ to d1, then deploys
```

The free plan allows 10 ms of CPU per request: plenty to predict (< 1 ms), not enough to retrain. So the model's calibration is computed at build time and retraining runs offline:

- `npm run cf:retrain` pulls every feedback row from D1, retrains and writes the params back. The site picks them up within a minute.
- `.github/workflows/retrain.yml` does the same every night, once the repo has the secrets `CLOUDFLARE_API_TOKEN` (a token with D1 edit permission) and `CLOUDFLARE_ACCOUNT_ID`.

Other useful commands:

```bash
npm run cf:dev            # the cloudflare version locally → http://localhost:8787, with a local d1 in .wrangler/
npx wrangler d1 execute carapace --remote --command "SELECT COUNT(*) FROM results"   # query the live data
```

<details>
<summary>Setting it up on a new Cloudflare account</summary>

```bash
npx wrangler login
npx wrangler d1 create carapace           # paste the printed database_id into wrangler.jsonc
npx wrangler secret put IP_SALT           # any long random string, salts the hashed ips
npm run cf:deploy                         # the first time, it asks for a workers.dev subdomain
```
</details>

## Project layout

```
server.js                   node entry: wires the db, model, api and static files together
server/
  routes.js                 the json api (results, feedback, comments, reports, model, stats), shared with the worker
  sql.js                    every query, shared by the node and d1 stores
  errors.js                 HttpError (status + message safe to show)
  db.js                     node sqlite store (runs migrations/ on start)
  model-service.js          live model params, retrained from the raw feedback log (debounced)
  http.js                   json responses, body parsing, static files with gzip + 304s
  rate-limit.js             salted ip hashing + in-memory sliding window limiter
worker/
  index.js                  cloudflare entry: static assets + the same api on d1
  d1.js                     d1 store + rate limiter on the hits table
  model.js                  predict-only model, params trained offline and read from d1
migrations/*.sql            the database schema, for d1 and node
wrangler.jsonc              cloudflare config
.github/workflows/          nightly model retrain on cloudflare
public/
  index.html, css/          turtle-themed single-page app
  js/app.js                 boot + hash router
  js/views/                 one module per page: home, quiz, result, catalog, species, about, get involved
  js/ui/                    svg art, photos + credits, diet/habitat icons, shared markup
  js/lib/                   dom, api, localStorage, text and seeded-rng helpers
  js/model.js               the decision model, shared by browser and server
  js/questions.js           the 67 questions (7 chapters) and their trait targets
  js/tuning.js              option targets fitted on persona runs (generated)
  js/catalog.js             regions, shell families, iucn statuses
  js/groups.js              taxonomy / habitat / diet groupings, shared by browser and build
  data/species.json         built species catalog (do not edit by hand)
  data/details/<id>.json    built field-guide profiles, one per species
data/raw/*.json             species source data, one file per family group
data/details/*.json         field-guide source data (appearance, behaviour, threats, …)
data/personas/              llm persona runs used to tune the model (briefs, bios, answer sheets)
scripts/                    validators, data build, model checks + simulator, cloudflare build + retrain
scripts/personas/           persona experiment: make sheets, score, cross-validate, fit
docs/DESIGN.md              every design decision and its justification, with measurements
docs/DATA_SCHEMA.md         species schema + trait rubric
docs/DETAILS_SCHEMA.md      field-guide schema
```

## Editing species data

1. Edit `data/raw/<group>.json` or `data/details/<group>.json`.
2. Validate and rebuild:
   ```bash
   node scripts/validate-raw.mjs data/raw/*.json
   node scripts/validate-details.mjs data/details/*.json
   node scripts/build-data.mjs        # photo lookups are cached in data/image-cache.json
   ```
3. Check everything still holds:
   ```bash
   node scripts/check-model.mjs       # math: % agrees with rank, ranges, training gradient, determinism (exit 1 on failure)
   node scripts/simulate.mjs          # model quality on synthetic quiz-takers
   node scripts/groupings.mjs         # how species fall into the habitat / diet / taxonomy groups
   node scripts/check-photos.mjs      # every photo loads at every size; flags file names that don't name the species
   node scripts/personas/fit.mjs      # how the model does on the llm personas (--cv to compare tuning strategies)
   ```
   A photo found to show the wrong species goes in `REJECTED_PHOTOS` in `scripts/build-data.mjs`.
4. Publish with `npm run cf:deploy`.

## Editing questions

Questions and their trait targets live in `public/js/questions.js`. Persona-fitted targets from `public/js/tuning.js` are applied on top, and only while a question's text is unchanged, so editing a question's wording drops its tuning (`check-model.mjs` flags those). To refit after editing, run `node scripts/personas/fit.mjs --write`.