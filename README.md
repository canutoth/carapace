# 🐢 Carapace: Which turtle are you?

A 67-question personality quiz that matches you with one of **431 turtle species**: every living turtle and tortoise, the recently extinct ones, and 63 fossil species from deep time. It comes with a searchable field guide where anyone can read about each species and leave anonymous comments.

## Run it

Needs **Node.js 22.5 or newer**. The server has no dependencies and needs nothing installed.

```bash
node server.js            # → http://localhost:3000   (PORT=8080 node server.js to change)
```

Data is stored in `data/carapace.sqlite`, which is created automatically.

## Deploying to Cloudflare (free)

The same site also runs on Cloudflare Workers + D1, inside the free plan. `public/` is served as static assets and `worker/index.js` runs the same api routes against a D1 (SQLite) database. The free plan allows 10 ms of CPU per request, which is plenty to predict (< 1 ms) but not to retrain, so training runs offline (`npm run cf:retrain`, or daily from the GitHub action).

Once, to set it up:

```bash
npm install                                   # installs wrangler (the only dependency, dev only)
npx wrangler login                            # opens the browser to log in to cloudflare
npx wrangler d1 create carapace               # prints a database_id: paste it into wrangler.jsonc
npx wrangler secret put IP_SALT               # any long random string, salts the hashed ips
```

Then, every time you want to publish:

```bash
npm run cf:deploy                             # applies migrations/ to d1, then deploys
```

The site goes live at `https://carapace.<your-subdomain>.workers.dev` (a custom domain can be added in the Cloudflare dashboard).

- **Try it locally first:** `npm run cf:dev` → http://localhost:8787, with a local D1 in `.wrangler/`.
- **Retrain the model** from the feedback in D1: `npm run cf:retrain` (add `-- --local` for the dev database). The worker picks the new params up within a minute.
- **Daily retrain:** `.github/workflows/retrain.yml` runs it every night once the repo has the secrets `CLOUDFLARE_API_TOKEN` (a token with D1 edit permission) and `CLOUDFLARE_ACCOUNT_ID`.
- **Read the data:** `npx wrangler d1 execute carapace --remote --command "SELECT COUNT(*) FROM results"`.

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
public/
  index.html, css/          turtle-themed single-page app
  js/app.js                 boot + hash router
  js/views/                 one module per page: home, quiz, result, catalog, species, about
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