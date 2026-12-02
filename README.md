# 🐢 Carapace: Which turtle are you?

A 67-question personality quiz that matches you with one of **431 turtle species**: every living turtle and tortoise, the recently extinct ones, and 63 fossil species from deep time. It comes with a searchable field guide where anyone can read about each species and leave anonymous comments.

## Run it

Needs **Node.js 22.5 or newer**. There are no dependencies and nothing to install.

```bash
node server.js            # → http://localhost:3000   (PORT=8080 node server.js to change)
```

Data is stored in `data/carapace.sqlite`, which is created automatically.

## Project layout

```
server.js                 HTTP server + JSON API (comments, results, feedback, model) on node:http + node:sqlite
public/
  index.html, css/        turtle-themed single-page app
  js/app.js               views: home, quiz, result, field guide, species, about
  js/questions.js         the 67 questions (7 chapters) and their trait mappings
  js/model.js             the decision model, shared by browser and server
  js/groups.js            taxonomy / habitat / diet groupings, shared by browser and build
  data/species.json       built species catalog (do not edit by hand)
  data/details/<id>.json  built field-guide profiles, one per species
data/raw/*.json           species source data, one file per family group
data/details/*.json       field-guide source data (appearance, behaviour, threats, …)
scripts/                  validators, data build (adds Wikimedia photos + credits), model simulator
docs/DESIGN.md            every design decision and its justification, with measurements
docs/DATA_SCHEMA.md       species schema + trait rubric
docs/DETAILS_SCHEMA.md    field-guide schema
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
   ```
   A photo found to show the wrong species goes in `REJECTED_PHOTOS` in `scripts/build-data.mjs`.

## Moderation

Comments auto-hide after 3 reports. To review them:

```bash
sqlite3 data/carapace.sqlite "SELECT id, species, name, body, reports FROM comments WHERE hidden = 1"
sqlite3 data/carapace.sqlite "UPDATE comments SET hidden = 0 WHERE id = 42"   # restore
```

See [docs/DESIGN.md](docs/DESIGN.md) for how the decision model works and why it was built this way.
