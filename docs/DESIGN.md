# Carapace: design decisions and their justification

This document explains every significant choice behind Carapace: the stack, the
architecture, the decision model, the data and the visual design. For each one it gives
the alternatives considered and why they lost. Where a choice could be measured, the
numbers come from `scripts/simulate.mjs` or from the build.

---

## 0. What the product has to do

From the brief:

1. A **67-question** personality quiz.
2. The outcome is **one turtle out of every species that ever existed**: marine, freshwater, terrestrial, extinct. That is 431 species today: 358 living, 10 recently extinct and 63 fossil.
3. A **decision model** picks the result, and it **improves** with use.
4. A **turtle-themed** design that is treated as important.
5. A **catalog** of all species, grouped into categories, with **search**, where people can read about each species and leave **anonymous comments** (no login).
6. A **result page** in the style of personality quizzes: a picture of the species, what it says about you, and a link to that species' catalog page.
7. (Added later) species pages with the **depth of a conservation profile**, as on conserveturtles.org: appearance, stats, diet, habitat, reproduction, threats and conservation. This applies to every family, not only sea turtles.

Three non-functional goals follow from these. The site must be **easy to run and to keep running** (it is a hobby-scale project). It must be **honest**, meaning accurate biology, credited photos and transparent scoring. And it must be **pleasant to finish**, because 67 questions is long.

---

## 1. Tech stack

| Layer | Choice | Main alternatives | Why this one |
|---|---|---|---|
| Runtime | **Node.js ≥ 22.5** (tested on 26) | Python/Flask, Go, serverless functions | The decision model must run in the **browser** (instant results, works offline) and on the **server** (to log and learn). With JavaScript on both sides, `public/js/model.js` is imported **verbatim** by both, so the prediction the server logs can never drift from the one the user saw. Any other backend language would need a second implementation of the model kept in sync by hand. |
| HTTP | **`node:http`**, no framework | Express, Fastify, Next.js | The API has six routes. A framework adds a dependency tree, upgrade churn and supply-chain risk for routing we can write in ~60 lines. |
| Database | **SQLite via built-in `node:sqlite`**, WAL mode | Postgres, MongoDB, a JSON file, Firebase/Supabase | Comments and quiz results are small, relational, append-mostly and single-writer, which is exactly what SQLite is best at. Built into Node, so there is no `npm install` and no DB server. Backup is copying one file. A JSON file has no atomic concurrent writes. Postgres means running a server for a few MB of data. Hosted BaaS (Firebase etc.) adds accounts, cost, vendor lock-in and sends visitor data to a third party, which conflicts with "anonymous, no login". |
| Frontend | **Vanilla ES modules, no build step** | React/Vue/Svelte + Vite | Four views (home, quiz, result, catalog/species) in about 1,000 lines of JavaScript. Without a toolchain anyone can open a file and edit it, nothing needs compiling, and the JS + CSS payload is about 125 KB uncompressed, smaller than React alone. The cost is hand-written HTML templating. We mitigate it by running every interpolated value through one `esc()` function, which is also our XSS defence. |
| Routing | **Hash routes** (`#/species/chelonia-mydas`) | History API with server rewrites | Works on any static host or CDN without rewrite rules, and result links stay shareable. The server also has an SPA fallback, so moving to pretty URLs later is a small change. |
| Dependencies | **Zero at runtime** (only `wrangler` as a dev dependency, for Cloudflare) | — | Nothing to install, audit or patch. The app runs with `node server.js` on any machine with a modern Node. |
| Hosting | **Cloudflare Workers + D1, free plan** (the Node server still works anywhere) | Render free, Fly.io, Railway, a free Oracle/Google VM | The database needs a disk that survives restarts, which free container hosts don't give. D1 is SQLite, so the schema (`migrations/`) and every query (`server/sql.js`) are shared, and the api routes (`server/routes.js`) run unchanged on both. The free plan's limit of 10 ms of CPU per request is the one constraint: prediction takes under 1 ms, but calibration (~300 ms) moves to the build (`scripts/build-worker-data.mjs`) and retraining (~0.7 s per 1,000 feedback rows) to an offline job (`scripts/cf-retrain.mjs`, run daily by a GitHub action). A VM would keep online retraining but means maintaining a server. |

**What we gave up:** server-side rendering (and with it, SEO for species pages), and the convenience of a component framework. Both are reasonable later additions if the site grows. Neither is needed to meet the brief.

---

## 2. Architecture

```
                 build time (once)                                   run time
 ┌──────────────────────────────────────────┐   ┌──────────────────────────────────────────────┐
 │ data/raw/*.json      (species + traits)  │   │ Browser                                      │
 │ data/details/*.json  (field-guide depth) │   │  app.js ── questions.js ── model.js ◄──┐     │
 │        │  validate-raw / validate-details│   │    │  quiz runs fully client-side      │     │
 │        ▼                                 │   │    │  fetch species.json (gzipped)     │     │
 │ scripts/build-data.mjs ── Wikipedia API ─┼─► │    │  fetch details/<id>.json lazily   │same │
 │        │   (photo + author + licence)    │   │    ▼                                   │file │
 │        ▼                                 │   │ server.js (node:http)                  │     │
 │ public/data/species.json (431, 215 KB gz)│   │  /api/results   → recompute & log ─────┘     │
 │ public/data/details/<id>.json (431)      │   │  /api/results/:id/feedback → retrain model   │
 └──────────────────────────────────────────┘   │  /api/comments  (anonymous, rate-limited)    │
                                                │  /api/model, /api/stats                      │
                                                │        ▼                                     │
                                                │ data/carapace.sqlite (comments, results,   │
                                                │                         model)               │
                                                └──────────────────────────────────────────────┘
```

Key decisions:

- **Species data is static and versioned; user data is dynamic.** Reference data (431 species) is JSON in git, reviewed like code, validated by scripts and shipped as a static file. Only user-generated data (comments, quiz results, feedback) lives in the database. Reference data can therefore be corrected with a normal diff and redeployed, and no database migration is ever needed to fix a typo in a turtle's diet.
- **One file per family, validated.** The dataset was written in 9 family-scoped files so each could be produced and reviewed independently. `scripts/validate-raw.mjs` and `scripts/validate-details.mjs` enforce the schemas (`docs/DATA_SCHEMA.md`, `docs/DETAILS_SCHEMA.md`): enums, trait ranges, id format, uniqueness and every-species-has-details. The build refuses invalid data.
- **Photos resolved at build time, not per visit.** Querying Wikipedia from every visitor's browser for 431 species would be slow and rude to Wikipedia. The build asks once, with throttling and `Retry-After` handling, caches the result in `data/image-cache.json`, and records each photo's **author and licence**, which the species page displays. That attribution is legally required by the Creative Commons licences. Coverage: **387 species have a photo of their own**.
  - **Where the photos come from.** First the species' Wikipedia article. If the article has no photo, the build looks on Wikimedia Commons, first in the species' own category, then for files whose names contain the scientific name.
  - **No photo is shown twice.** A Commons photo is only used if no other species uses the same file; this rejects museum plates that show two species. If two Wikipedia articles share one photo (usually after a taxonomic split), it is kept for the species named in the file name.
  - **Borrowed photos.** 32 species only have a photo of a related species in the same genus. It is shown, with a label saying so, only at the top of the species' own page.
  - **Drawings.** Everywhere else, and for the 12 species with no photo at all, a procedural SVG turtle tinted by family is shown. This means a list such as "Similar shells" never repeats one picture under several names.
- **Two-tier payload.** `species.json` holds what the quiz and catalog need: names, traits, personality, photo (860 KB raw, ~215 KB gzipped, served compressed). The long field-guide text (appearance, behaviour, reproduction, conservation…) lives in one small file per species, fetched only when that page opens. Sending 431 profiles' worth of paragraphs to someone who only wants to take the quiz would be wasteful.
- **Code and data revalidate on every load; images are cached for a day.** HTML, JS, CSS and JSON are sent with `Cache-Control: no-cache` plus `Last-Modified`, so an unchanged file costs a tiny 304. A short `max-age` would have been simpler, but during testing it left a browser running an old `app.js` after a fix. Worse, it could leave a visitor running an old `model.js` against a server that has a newer one, so their result would differ from what the server logs and learns from.
- **The server never trusts the client's verdict.** `POST /api/results` receives only the answer indices, validates them and **recomputes** the top species with the server's current model before logging. A tampered client can't poison the training data with fake predictions.

---

## 3. The decision model

### 3.1 Why not the usual approaches

| Approach | Why it doesn't fit |
|---|---|
| **Point tally** (each answer gives points to some outcomes, as in most BuzzFeed-style quizzes) | It works for 4–16 outcomes. With **431** it would mean hand-assigning 67 × ~4 options × 431 species, about 115,000 arbitrary judgements, and every new species would require revisiting all of them. |
| **Decision tree / classifier trained on labelled data** | Needs thousands of labelled (answers → "true turtle") examples, which don't exist at launch (cold start). Trees also shine when *asking fewer questions adaptively*, but the brief fixes the length at 67. |
| **LLM picks the turtle** | Not reproducible or explainable, costs money per quiz, needs a network call, and can't learn from feedback in a controlled way. |

### 3.2 What we use: interpretable prototype matching in a biological trait space

Each **species** is a point in a 14-dimensional trait space, scored 0–10 from its **real biology** (rubric in `docs/DATA_SCHEMA.md`): aquatic, roaming, size, longevity, boldness, sociality, carnivory, nocturnal, adaptability, armour, quirk, energy, warmth and ancient. It also has a home region and a family group.

Each **answer option** nudges a few traits toward target values. "Snap. Instantly." pushes boldness toward 10, and "Same spot, same time, every single day" pushes roaming toward 0 and adaptability toward 2. Some options also vote for a region ("Bayous, cypress swamps…" → North America) or a family ("A neat hinged box that shuts tight" → box turtles).

The **taker's profile** `u` is the weighted average of those targets. Each species is then scored:

```
dist(s) = Σₜ αₜ·cₜ·(uₜ − sₜ)² / Σₜ αₜ·cₜ                 ← importance- and confidence-weighted trait distance
eff(s)  = (dist(s) + ¼) · e^−(γ·regionShare(s) + κ·familyShare(s) + β(s) + hub(s))
match % = 100 − 10·√eff(s)                               ← shown to people; ranking is by smallest eff
```

The shares are the fraction of the taker's region and family votes that went to the species' region and family (0–1). With γ = 0.6 and κ = 0.2 (set from the persona study, §3.5), a taker who put every region vote on one region cuts those species' distances by about 45%, every family vote on one group by about 18%, and both together by about 55%. That is enough to settle a choice between similar turtles on different continents, but not enough to beat one that is clearly closer on traits. The ranking and the percentage come from the **same** number, so a runner-up can never show a higher percentage than the winner. As a rough reading, an average gap of 1 point per trait is about 90%, 2 points about 80% and 3 points about 70%.

**Why this form replaced the first version.** The first model added the affinities to a negative distance: `score = −dist/τ + γ·region + κ·family + β`, with γ = 1.6, κ = 1.4, τ = 7. A user reported two symptoms of that design:

1. **Family votes overrode biology.** With τ = 7, the whole spread of trait distances among plausible matches was worth about 0.5 points of score, while half of one's family votes on snapping turtles was worth 0.7. The reported taker got the Central American snapping turtle despite gaps of 4.7 points on sociality and 3.2 on "ancient". Ninety-four species were closer on traits. With the new form and the same answers, 25 are. The remaining gap is the hubness correction (c) at work, because that taker's answers were close to the population average.
2. **The percentage disagreed with the ranking.** The percentage was computed from the trait distance alone, while the rank also used affinities and biases. The winner showed 75% and four runners-up showed 79%.

The multiplicative form bounds the effect of preferences, so they can only ever rescale the distance. It also makes one number serve both the rank and the display.

Why this design:

- **It works from day one.** Knowledge comes from biology, not from user data, so there is no cold-start problem.
- **It scales with the catalog.** Adding a species means scoring 14 traits. The questions don't change.
- **It explains itself.** The result page names, in plain words, the traits you and the species share most ("Night owl · Unhurried · Tropical"), and the "shell-print" chart plots both profiles side by side. An earlier panel that showed the raw trait scores ("you scored 6.5, it scores 6") was dropped after user feedback: it read like a debugging view rather than a personality result.
- **It is honest about the biology.** Your turtle is matched on what that animal actually does: a bold, ambush-feeding, nocturnal taker gets a snapping turtle because snapping turtles are like that.

### 3.3 Refinements, each justified by a measured problem

Measurements come from `node scripts/simulate.mjs`, which runs three synthetic populations:

- **Perfect impersonators** answer every question as the given species would. Can each species be reached?
- **Noisy impersonators** do the same but answer 30% at random, which is closer to real people.
- **Random takers** carry no signal at all. This shows *structural* biases.

**(a) Confidence weighting `cₜ`.** Some traits are touched by many answers and some by few. `cₜ = 1 − e^(−(nₜ+½)/2.5)` makes a trait with little evidence count less instead of defaulting to a misleading 5.

**(b) Population prior.** Problem: the first version sent **50.5% of random takers to a fossil**. The cause: "ancient" only appears in answers that push it *up* ("older than the dinosaurs", "the Triassic"), so any neutral taker drifted toward deep time. Fix: every profile starts at the average turtle (the mean of all 431 species), worth one answer, and "ancient" starts at 1 with the weight of three answers. Matching with a fossil now takes several deliberate choices. Result: fossils fell to **23%** of random takers, and two incidental "ancient" nudges were removed from questions where they didn't belong.

**(c) Hubness correction.** Problem: in nearest-neighbour matching, items near the centre of the space ("hubs") win for many vague profiles. Without a correction, one species, *Heosemys grandis*, wins for **13%** of random takers. Fix, borrowed from cross-domain similarity local scaling (CSLS) in retrieval: score every species against 600 seeded random profiles and subtract a fraction of each species' excess average score. The process is deterministic, so browser and server compute identical offsets.

The correction has a cost: it makes "central" species harder to win, so the winner can sit further from the taker on raw traits. `simulate.mjs` therefore also reports **agreement**: for each random taker, how many species are closer on traits alone than the winner. The strength was chosen by sweep, with the earlier γ = 0.3 and κ = 0.35 (1,500 random takers per row):

| hub strength | perfect top-1 | perfect top-3 | noisy: own species in top-10 | noisy: right family group | random: distinct winners | random: most common winner | agreement: median / 90th pct closer species |
|---|---|---|---|---|---|---|---|
| 0.5 | 80.7% | 96.1% | 85.6% | 76.3% | 127 | 12.9% | 1 / 8 |
| **0.8 (chosen)** | **81.4%** | **96.1%** | 91.4% | 81.2% | 198 | 5.2% | 3 / 34 |
| 1.0 | 81.0% | 95.8% | 94.4% | 82.4% | 260 | 3.1% | 9 / 122 |
| 1.2 | 80.3% | 96.1% | 94.0% | 83.1% | 313 | 2.4% | 61 / 343 |

0.8 is the compromise. Below it, one "average" turtle takes one random taker in eight. Above it, the winner is often visibly worse on traits than dozens of alternatives, which is the mismatch people notice on the trait chart. The full run with the final settings (3,000 random takers) gives perfect top-1 81.4% and top-3 96.1%. Noisy takers find their own species in the top 10 91.4% of the time and the right family group 81.2%. There are 228 distinct winners, and the most common one takes 5.6%. Agreement is a median of 3 closer species. With the persona-tuned targets and weights of §3.5, the same run gives perfect top-1 83.8% and top-3 98.8%, noisy top-10 92.6% and family 81.2%, 268 distinct winners, a most common winner at 2.9%, fossils for 20% of random takers and the same agreement (median 3, 90th percentile 34). For comparison, the previous additive model had perfect top-1 71.5% and top-3 94.0%, noisy top-10 90.5% and family 82.1%, and a most common winner at 3.2%. The perfect top-1 misses that remain are near-identical sister species, such as different Galápagos island tortoises, which no 67-question personality quiz could honestly tell apart.

**(d) Preference weights, first γ = 0.3, κ = 0.35, now γ = 0.6, κ = 0.2.** The first values were swept at hub 0.8 on synthetic takers only. At γ/κ = 0.2/0.25, the noisy-taker family accuracy dropped to 78.7%. At 0.4/0.5, perfect top-1 gained only 0.7 points, while preferences started overriding traits more often (the 90th percentile of closer species rose from 34 to 48). Synthetic impersonators answer region questions exactly like their species, so they can't tell how much a real person's region vote is worth. The persona study (§3.5) could, and moved weight from family to region.

### 3.4 How it improves: learning to rank from feedback

After the result, takers rate the fit (1–5 turtles) and can optionally say "actually I'm more of a…" by picking a runner-up or searching any species. That gives **pairwise preferences**, the natural signal for a ranking model:

- picked B instead of predicted A → B should outrank A for this profile;
- rated 4–5 → A should outrank the runner-up;
- rated 1–2 with no pick → A's bias goes down a little.

The server replays **all feedback from the raw log** using a logistic pairwise loss (as in RankNet) with analytic gradients. It updates:

- **αₜ**, how much each of the 14 traits matters (clamped to 0.25–4);
- **γ, κ**, how much region and family votes matter (clamped to 0–1, i.e. at most a ×e shrink of the distance for a fully committed taker);
- **β(s)**, a per-species bias, which by default can only go **down** (clamped to −0.6…0, at most ×1.8 on the distance; `betaMode: 'demote'`).

Why β can no longer go up: replaying the persona feedback (§3.5) showed that a positive β for every "I'm more of a…" pick makes that species closer for *everyone*, not just for takers like the one who picked it. A handful of picks turned a few species into new hubs. With β free in both directions, held-out top-1 fell from 10.3% (no β) to 6.3%. Letting β only demote species that keep getting low ratings gave 11.7% and the best family accuracy. The `full` and `off` modes are kept in `train()` for comparison.

Why this parameterisation:

- **Few parameters, so it is safe with little data.** It has 14 + 2 + one bias per species. A richer model, such as learning every option's trait targets (67 × 4 × 14 ≈ 3,750 weights), would overfit wildly on the first few hundred ratings online. Those targets are instead fitted offline, with strong regularisation, from labelled personas (§3.5).
- **Regularised.** Each epoch pulls α back toward 1 and decays β, so a handful of loud votes can't hijack the model.
- **Replay from the raw log, not incremental mutation.** The model is a pure function of (questions, species, feedback). It is reproducible and auditable: `/about` shows the current learned weights live. If the algorithm improves, the whole history is retrained in milliseconds. Bad feedback can be deleted and the model rebuilt.
- **Debounced retraining** on the Node server (1.5 s after the last feedback). On Cloudflare it is a daily offline job instead, because training doesn't fit the free plan's CPU limit per request. Either way it replays the whole log, so the result is the same.
- **Abuse resistance.** Feedback can only be attached to a result the server itself logged, within 7 days. Result logging is rate-limited per (hashed) IP.

Verified end to end: submitting a 5-star feedback through the site is logged, replayed and reflected in `/api/model` (`trainedOn` goes up; with `demote`, β stays ≤ 0).

### 3.5 Tuning with simulated personas

The synthetic takers of §3.3 answer *as their species would by construction*, so they test reachability but not whether real people, who answer about their lives, end up with the turtle that fits them. Real labelled data doesn't exist yet, so we made a stand-in: 300 written personas, each built from one species, who took the quiz blind.

**Method** (`scripts/personas/`, data in `data/personas/`):

1. `make-sheets.mjs` picks 300 species (seed 4242, spread over all families and eras) and writes for each a brief with its 14 trait scores, region and family group, but **not its name**.
2. An LLM wrote a short human bio for each brief (job, habits, social life, where they like to be). A different LLM session, which saw only the bio, then answered all 67 questions from a lettered sheet in the on-screen option order. All 300 answer sheets were valid; answers from different personas agree on about 30% of questions, so they are not templated.
3. Each persona's result is scored against its source species with a fixed feedback rule: 5 stars if the quiz returned that exact species; otherwise, by the root-mean-square trait gap between the returned species and the expected one, ≤ 1 → 4, ≤ 1.6 → 3, ≤ 2.3 → 2, else 1. At 3 stars or less the persona "picks" its expected species, like a real person using "actually I'm more of a…".
4. `fit.mjs` uses that feedback in two ways. It refits every option's trait targets by per-trait **ridge regression** toward the hand-written values (λ = 0.5, clamped to 0–10, rounded to 0.1). The profile is linear in the targets, so this is a closed-form fit, and the ridge keeps every target close to what a person would write by hand. It also grid-searches γ, κ and the hub strength. Everything is measured with **5-fold cross-validation** by persona (fold = hash of the persona id), so the numbers below are on personas the fit never saw.

**Results** (held-out, 300 personas):

| setting | top-1 | top-3 | top-10 | right family group | MRR | median rank | mean rating | RMS trait gap |
|---|---|---|---|---|---|---|---|---|
| hand-written targets, γ 0.3 κ 0.35 hub 0.8 | 11.3% | 25.3% | 49.0% | 42.7% | .231 | 12 | 2.27 | 1.91 |
| fitted targets | 16.7% | 33.7% | 55.3% | 53.0% | .299 | | | |
| fitted targets + γ 0.6 κ 0.2 hub 1.0 | 19.3% | 38.0% | 63.0% | 54.3% | .338 | 5 | 2.89 | 1.41 |
| **fitted targets + γ 0.6 κ 0.2 hub 0.8 (shipped)** | **17.7%** | **37.7%** | **61.7%** | **54.0%** | **.322** | | **2.91** | **1.39** |
| shipped + online replay, β demote only | 18.7% | 35.0% | 64.0% | 60.7% | | | | |

The grid search picked γ 0.6, κ 0.2 and hub 1.0 on every fold. We ship hub 0.8: it gives the best mean rating and the smallest trait gap, and §3.3 showed that above 0.8 winners get visibly worse on traits for vague takers. The fitted targets moved 423 option values, written to `public/js/tuning.js` and applied over `BASE_QUESTIONS` in `questions.js`. `check-model.mjs` fails if a tuned entry no longer matches its question's text, so editing a question never silently keeps stale tuning. Six questions changed their on-screen order as a side effect (the shuffle avoids monotonic orders by the main trait); answers are stored by index, so old results are unaffected.

**Caveats.** These are LLM-written personas, not people: they may be more consistent and more literal than real takers, so the absolute numbers are optimistic and only the comparisons between settings matter. The briefs gave region affinity explicitly and the bios often mention a place, which probably inflates the gain from a higher γ. Bios written late in a batch were thinner than early ones. When real feedback accumulates, rerun `fit.mjs --cv` on it (or on both) before trusting these settings.

---

## 4. The 67 questions

- **Seven chapters**: Hatchling Days, Home Waters, Shell & Self, The Daily Paddle, Pod & Solitude, The Long Migration, Deep Time. They follow a turtle's life from nest to deep time. They give 67 questions a narrative, and the chapter cards are natural rest points; long surveys lose people without them.
- **Everyday questions mapped to biology.** People can answer questions about parties, texting, conflict, holidays and food. Each option is quietly mapped to the trait it reveals: texting "three to six months later" means low energy and high longevity. Questions that ask directly about turtles ("which shell feels like yours?", "be honest about your neck") are saved for the last chapter, when the taker is invested and they add humour.
- **Every trait is covered from several angles** (between 19 and 47 answer options touch each trait; 20 options carry region votes, 17 carry family votes), so no single question decides an outcome.
- **Region and family questions are deliberately few and soft.** They break ties between biologically similar species on different continents without letting a holiday preference override personality.
- **Options are shown in a fixed shuffled order.** Most questions were written from one extreme to the other ("1 = shy … 4 = snap instantly"), and 36 of 67 listed their options in trait order. That lets people game the quiz, and it nudges them toward the middle. Each question's display order is now a shuffle seeded by the question text. It looks random, but it is the same for everyone and on every visit, and no question shows its options in ascending or descending order of its main trait (checked for all 67). Answers are still stored by the option's real index, so saved results and training data are unaffected.
- **One question per screen, auto-advance, number keys 1–5 (by on-screen position), back button, and progress saved in `localStorage`.** At about 8–10 minutes, people get interrupted, and losing 40 answers would end the quiz for most of them.

---

## 5. Visual design

**Concept: the quiz is a hatchling's journey to the sea.** The progress bar is a beach. A hatchling crawls from the nest (🥚) toward the waves, leaving tracks, as you answer. The loading state is an egg wobbling as it hatches. The metaphor turns "67 questions" from a chore into a journey with a visible destination.

| Element | Choice | Justification |
|---|---|---|
| Palette | Deep sea teal `#0d3b3a`, moss `#2f6b4f`, sand `#fbf3e2`, shell amber `#d9a441`, coral `#e2694a` | Every colour comes from turtle habitats: sea, seagrass, nesting beach, carapace, reef. Coral is reserved for **threats and warnings**, which ties the alarm colour to conservation. Teal-on-sand text exceeds WCAG AA contrast. |
| IUCN status pills | Red → orange → yellow → green, with black for Extinct and bone for Fossil | Mirrors the IUCN Red List's own colour convention, so people familiar with conservation read it instantly. |
| Display type | **Fraunces** (soft, organic variable serif) | Evokes natural-history field guides and museum labels, gives the brand character, and its "soft" optical sizes keep it friendly rather than academic. |
| Body type | **Nunito** (rounded sans) | Rounded terminals echo the shell motif and read well at small sizes and on phones. |
| Motifs | Hexagonal **scute pattern** background, hex-clipped icon badges, wave dividers, an animated swimming turtle in the hero | Turtle-themed *structurally*, not just through emoji: the hexagon is the carapace's own geometry and runs through the whole interface. |
| Result page | Big photo with match badge, italic tagline, personality text, strengths, a "watch your shell" growth note, "what you have in common" trait tags, fun fact, then shell-mates and a trait chart | Follows the familiar personality-quiz shape (identity, flattery, gentle critique, shareable). It then adds what most quizzes lack: an explanation and a real animal to learn about, with a prominent link to its catalog page. |
| Species page | Photo hero with credit; an "At a glance" stats box (size, weight, lifespan, population, clutch, range); appearance; diet tiles; habitat tiles; behaviour; nesting and life cycle; threats; conservation (or "How it was lost" for recent extinctions, "Discovery & significance" for fossils); persona; shell-print; similar species; comments | Matches the **information depth** of the conserveturtles.org profiles you pointed to (description, details box, "what we eat", habitats, threats, status). It applies that to all 431 species and adapts the sections for extinct and fossil animals. Unlike that site, each page has species-specific text rather than shared habitat boilerplate. |
| Motion | Subtle (swimming, waddling, hatching), all disabled under `prefers-reduced-motion` | Gives delight without hurting accessibility. |
| Accessibility | Real `<button>`s, `role="radiogroup"` with `aria-checked` on answers, `aria-live` on question changes, visible focus rings, a skip link, keyboard-only quiz, alt text and SVG labels | Personality quizzes are often mouse-only. This one is fully usable by keyboard and screen reader. |
| Responsive | Single-column below 860 px; sticky search toolbar; card grid that reflows | Most quiz traffic is mobile. |

---

## 6. Catalog and search

- **Ten categories based on taxonomy, named for people**: Sea Turtles; Tortoises; Pond, Box & Map Turtles; River, Leaf & Box Turtles; Mud & Musk; Snapping & Big-headed; Softshells & Pig-nose; Austro-American Side-necks; Afro-American Side-necks; Prehistoric. Each corresponds to one or two families, so the grouping is scientifically sound, but the labels describe what people actually picture. Fossils get their own category because they span many lineages, and to a reader "extinct for 70 million years" is the defining fact. Recently extinct species, like the Pinta Island tortoise, stay with their living relatives, because they are part of those groups' modern story.
- **Three more ways to arrange the guide: taxonomy, habitat and diet.** Readers come with different questions ("what's related to this?", "what lives in deserts?", "which ones eat jellyfish?"), so an "Arrange by" switch regroups the same 431 entries four ways. The rules live in `public/js/groups.js`, shared by the build (which stamps each species with its group keys) and the browser (which needs the names). `node scripts/groupings.mjs` prints how every species falls.
  - *Taxonomy* uses the two living suborders, hidden-necked (Cryptodira, 301) and side-necked (Pleurodira, 104), plus stem turtles and early offshoots (26). Within each suborder, entries are nested by family, using a hand-written table of all 36 families with common names. Mesozoic families whose placement is debated (baenids, pleurosternids, meiolaniids, Jurassic marine turtles) go in the stem group and the page says so, rather than pretending to certainty. Unlike the ten shell families, this view keeps fossils with their actual relatives: *Archelon* sits with the sea turtles.
  - *Habitat* puts each species in one primary setting: seas and coasts (29), rivers and lakes (190), ponds, swamps and marshes (103), forests (55), grasslands and scrub (39), deserts and dry lands (15). The aquatic trait decides between water and land lists. Within a list, the first setting the habitat text names wins, because the data lists the main habitat first. Semi-aquatic species (aquatic 4) go with whichever comes first. One group per species, rather than tags, keeps the sections a clean partition. Mixed cases are judgement calls (estuarine terrapins count as coasts; freshwater lagoons count as wetlands).
  - *Diet* has plant eaters (103), omnivores (204), predators and scavengers (83), and specialists (41: jellyfish, sponge, snail and insect feeders, and the one mushroom eater). The lead phrase of the diet text decides. When the text is vague ("Unknown", "Uncertain"), the 0–10 carnivory trait decides. "Specialist" is separate because a snail-crushing map turtle and a jellyfish-eating leatherback are the interesting answers to "what does it eat?", and filing them under "predators" would hide that.
- **Search runs client-side over all 431 records.** It is instant on every keystroke, needs no server load and works offline once loaded. It folds accents (*Cuatro Ciénegas* = *cuatro cienegas*), requires every word to match, and searches common name, scientific name, family (scientific and common), suborder, habitat and diet text and groups, range, tagline, region, status and category ("amazon", "madagascar", "critically", "fossil", "cryptodira", "jellyfish" all work). Matches are highlighted.
- **Filters and sorting** are kept in the URL, so filtered views can be shared and bookmarked (`#/catalog?by=habitat&cat=desert`). Filters: a group of the current arrangement, plus living, threatened or extinct. Sort options: A–Z, scientific name, most matched, most discussed, biggest. Each species page links its habitat and diet groups back into the arranged guide.
- **Social proof on cards**: how many people matched each turtle and how many comments it has. This links the quiz to the catalog and invites exploring.

---

## 7. Anonymous comments without login

No accounts was a requirement. The design therefore has to prevent abuse without identity:

| Threat | Mitigation |
|---|---|
| Stored XSS | Text is stored raw and **escaped on output** everywhere. No HTML is accepted. Control characters are stripped. |
| Bots | Hidden **honeypot** field. Submissions that fill it are silently "accepted" and dropped. |
| Flooding | **5 comments / 10 min per IP**, **10-minute duplicate guard**, 1,000-character limit. |
| Privacy | IPs are never stored in plain text: only a **salted SHA-256 prefix**, and the salt is random per server start, so hashes can't be linked across restarts or reversed by dictionary. |
| Abusive content | A **Report** button on each comment, limited to one report per IP per comment per day. A comment is **auto-hidden after 3 reports**. Moderators can unhide it in SQLite. |
| Identity | Optional nickname, defaulting to "Anonymous Hatchling". The avatar is a 🐢 on a colour picked at random when the comment is posted and stored with it, so each comment keeps its colour and no images are uploaded. |

Trade-off: with no accounts, authors can't edit or delete their own comments. That is acceptable for short notes, and moderators can remove anything.

---

## 8. Data provenance, accuracy and limits

- **Source of truth for taxonomy:** the Turtle Taxonomy Working Group checklist (2021), species level only. The dataset holds **358 living species, 10 recently extinct species** (e.g. Pinta Island tortoise, the *Cylindraspis* tortoises of the Mascarenes) and **63 fossil species**, from Permian/Triassic stem turtles (*Eunotosaurus*, *Odontochelys*, *Proganochelys*) to Cenozoic giants (*Stupendemys*, *Megalochelys*, *Meiolania*).
- **"Every turtle that ever existed" cannot literally be done.** Hundreds of fossil turtle species are named, many from fragments with nothing to say about their life. The catalog includes the well-established, informative ones. More can be added at any time by appending to `data/raw/prehistoric.json`, with no other changes.
- **How the text was produced:** the species entries and field-guide profiles were drafted by AI research agents working family by family against a fixed schema and rubric, then machine-validated.
- **Fact-check pass (December 2026).** A second set of agents, one per data file, checked every one of the 431 species. They used:
  - the species' Wikipedia article;
  - The Reptile Database;
  - the IUCN Turtle Specialist Group's Turtles of the World checklist (2025) and its *Chelonian Conservation News* list of 2024–25 assessments;
  - Wikidata and GBIF's mirror of IUCN categories;
  - CITES and US Fish and Wildlife Service documents;
  - for fossils, the original descriptions where available.

  They changed only what a source contradicted or did not support, and cited a source for each change. The result was **461 field changes**:
  - **89 conservation statuses** updated. Examples: gopher tortoise VU → CR in 2026, alligator snapping turtle VU → EN, many map turtles and *Rhinoclemmys* reassessed in 2024–26.
  - **Several CITES years and appendices**, such as the 2013 CoP16 listings and the 2023 Appendix I upgrades for *Cuora galbinifrons* and *Batagur kachuga*.
  - **Ranges after taxonomic splits** (*Pelomedusa*, *Terrapene mexicana*, *Trachemys*, *Elseya*).
  - **Two swapped extinct Mauritius tortoises.**
  - **Fossil ages, discoverers and sizes.**

  The quiz traits and personality texts were out of scope and untouched. The diff against the pre-audit files was checked field by field to confirm this.
- **What is still uncertain.** The IUCN Red List website blocked automated access, so statuses come from those secondary mirrors rather than the Red List pages themselves. The checkers listed what they could not settle:
  - legacy 1996 assessments for many *Pelusios* and Australian chelids;
  - conflicting maximum sizes for some *Pelodiscus* and *Staurotypus*;
  - species that recent checklists merge or rename (*Chelodina walloyarrina* is now treated as *C. kuchlingi*; *Flaviemys purvisi* is placed in *Myuchelys*), which keep their entries here for now;
  - unverified clutch and weight figures for poorly studied species.

  **A herpetologist should still review these before a public launch.** Because the data is plain JSON, corrections are one-line diffs.
- **Photos:** Wikipedia's lead image for each species, otherwise a Wikimedia Commons file filed under or named after the species, with author and licence shown. Commons identifications are made by the uploaders and were not checked one by one. Genus-level stand-ins are labelled and appear only on the species' own page.

---

## 9. Privacy

- No accounts, no cookies, no analytics, no third-party scripts. Google Fonts is the only external request apart from Wikimedia images. Self-host the fonts if even that matters.
- Stored: quiz answers (as option indices, no identity), feedback ratings, and comments with an optional nickname.
- IPs are never stored raw. Comments keep a salted hash for rate limiting. On Cloudflare, rate-limit hits are kept in D1 for at most a day, and the salt is a secret (`IP_SALT`) mixed with the date, so a hash can't be reversed or followed from one day to the next.
- Kept on the visitor's device in `localStorage`: quiz progress, last result and which results they rated.

---

## 10. Known limitations and next steps

1. **Fine-grained learning from real people.** Option targets are now fitted offline from 300 simulated personas (§3.5). Once there are a few thousand real feedback rows, refit them (or a low-rank correction) on real data and evaluate on held-out feedback.
2. **SEO.** Pre-render species pages to static HTML at build time so the catalog is indexable.
3. **Moderation UI.** Add a small password-protected page for hidden or reported comments. SQLite is the moderation tool for now.
4. **Data review.** Do the expert review pass described in §8.
5. **Scaling.** One Node process with SQLite comfortably handles thousands of concurrent quiz-takers, because the quiz itself runs in the browser. Beyond that, put a CDN in front of `/public` and keep the tiny API as is.

## Re-running the evidence

```bash
node scripts/validate-raw.mjs data/raw/*.json
node scripts/validate-details.mjs data/details/*.json
node scripts/build-data.mjs            # photos are cached in data/image-cache.json
node scripts/simulate.mjs              # reachability / noise / hubness metrics
node scripts/simulate.mjs --hub 0      # compare without hubness correction
node scripts/check-model.mjs           # invariants, incl. stale tuning entries
node scripts/personas/fit.mjs          # persona report with the shipped settings
node scripts/personas/fit.mjs --cv     # 5-fold held-out comparison (table in §3.5)
node scripts/personas/fit.mjs --hyper  # grid search over γ, κ, hub inside each fold
node scripts/personas/fit.mjs --write  # refit option targets → public/js/tuning.js
```
