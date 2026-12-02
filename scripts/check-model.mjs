// Correctness checks for the decision model and the numbers the site displays.
// Usage: node scripts/check-model.mjs        (exits with code 1 if any check fails)
import { readFileSync } from 'node:fs';
import { QUESTIONS } from '../public/js/questions.js';
import {
  TRAITS, defaultParams, buildProfile, scoreParts, rankSpecies, matchPercent, calibrate, train, sharedTraits,
} from '../public/js/model.js';

const species = JSON.parse(readFileSync(new URL('../public/data/species.json', import.meta.url)));
let failures = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
  if (!ok) failures++;
};

let seed = 2024;
const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
const randomAnswers = () => QUESTIONS.map((q) => Math.floor(rand() * q.options.length));

const params = defaultParams();
params.hub = calibrate(QUESTIONS, species);

// 1. Question data
const badTargets = QUESTIONS.flatMap((q, i) => q.options.flatMap((o, k) => Object.entries(o.t || {})
  .filter(([t, v]) => !TRAITS.includes(t) || v < 0 || v > 10).map(([t, v]) => `Q${i + 1}.${k + 1} ${t}=${v}`)));
check('every answer targets a real trait with a value from 0 to 10', !badTargets.length, badTargets.join(', '));
check('67 questions, each with 4 or 5 answers', QUESTIONS.length === 67 && QUESTIONS.every((q) => q.options.length >= 4 && q.options.length <= 5));

// 2. Profiles, ranking and percentages over many random quiz-takers
let profileOutOfRange = 0, orderBreaks = 0, pctOutOfRange = 0, effMismatch = 0, softmaxOff = 0, sortBroken = 0;
for (let n = 0; n < 400; n++) {
  const p = buildProfile(QUESTIONS, randomAnswers());
  for (const t of TRAITS) {
    if (!(p.u[t] >= 0 && p.u[t] <= 10)) profileOutOfRange++;
    if (!(p.conf[t] >= 0 && p.conf[t] < 1)) profileOutOfRange++;
  }
  const ranked = rankSpecies(p, species, params);
  const pcts = ranked.map(matchPercent);
  for (let i = 1; i < ranked.length; i++) {
    if (pcts[i] > pcts[i - 1]) orderBreaks++; // a lower-ranked turtle must never show a higher %
    if (ranked[i].score > ranked[i - 1].score) sortBroken++;
  }
  for (const r of ranked) {
    if (Math.abs(Math.exp(-r.score) - r.parts.eff) > 1e-9 * r.parts.eff) effMismatch++; // score = -log(effective distance)
  }
  if (pcts.some((x) => x < 1 || x > 99)) pctOutOfRange++;
  if (Math.abs(ranked.reduce((a, r) => a + r.p, 0) - 1) > 1e-9) softmaxOff++;
}
check('profile values stay within 0–10 and confidence within [0, 1)', !profileOutOfRange, `${profileOutOfRange} violations`);
check('species are sorted best-first', !sortBroken);
check('match % never goes up as rank goes down (400 random takers × 431 species)', !orderBreaks, `${orderBreaks} breaks`);
check('match % stays between 1 and 99', !pctOutOfRange);
check('score is exactly −log(effective distance)', !effMismatch);
check('softmax probabilities sum to 1', !softmaxOff);

// 3. Analytic gradient used by training matches a numerical derivative
{
  const p = buildProfile(QUESTIONS, randomAnswers());
  const s = species[37];
  const base = scoreParts(p, s, params);
  let worst = 0;
  for (const t of TRAITS) {
    const analytic = -p.conf[t] * (base.sq[t] - base.dist) / (base.den * (base.dist + 0.25));
    const h = 1e-6;
    const bumped = { ...params, alpha: { ...params.alpha, [t]: params.alpha[t] + h } };
    const numeric = (scoreParts(p, s, bumped).score - base.score) / h;
    worst = Math.max(worst, Math.abs(analytic - numeric));
  }
  check('training gradient matches the numerical derivative', worst < 1e-5, `max error ${worst.toExponential(1)}`);
}

// 4. Determinism: browser and server compute the same hubness offsets and the same winner
{
  const again = calibrate(QUESTIONS, species);
  check('hubness calibration is deterministic', species.every((s) => again[s.id] === params.hub[s.id]));
  const serverLike = { ...defaultParams(), hub: again };
  let differ = 0;
  for (let n = 0; n < 100; n++) {
    const p = buildProfile(QUESTIONS, randomAnswers());
    if (rankSpecies(p, species, params)[0].species.id !== rankSpecies(p, species, serverLike)[0].species.id) differ++;
  }
  check('browser and server pick the same winner', !differ, `${differ}/100 differ`);
}

// 5. Learning: feedback "B fits better than A" should make B outrank A for that taker
{
  const answers = randomAnswers();
  const p = buildProfile(QUESTIONS, answers);
  const ranked = rankSpecies(p, species, params);
  const A = ranked[0].species, B = ranked[12].species;
  const feedback = Array.from({ length: 6 }, () => ({ answers, predicted: A.id, chosen: B.id, rating: 2 }));
  const learned = train(QUESTIONS, species, feedback, { hub: params.hub });
  const before = scoreParts(p, B, params).score - scoreParts(p, A, params).score;
  const after = scoreParts(p, B, learned).score - scoreParts(p, A, learned).score;
  check('feedback moves the chosen species up relative to the predicted one', after > before, `margin ${before.toFixed(3)} → ${after.toFixed(3)}`);
  const inBounds = TRAITS.every((t) => learned.alpha[t] >= 0.25 && learned.alpha[t] <= 4)
    && learned.gamma >= 0 && learned.gamma <= 1 && learned.kappa >= 0 && learned.kappa <= 1
    && Object.values(learned.beta).every((b) => Math.abs(b) <= 0.6);
  check('learned parameters stay within their documented limits', inBounds);
  check('no feedback → default parameters', JSON.stringify(train(QUESTIONS, species, [], { hub: params.hub }).alpha) === JSON.stringify(defaultParams().alpha));
}

// 6. "What you have in common" only names traits where taker and species are on the same side
{
  let wrongSide = 0, total = 0;
  for (let n = 0; n < 200; n++) {
    const p = buildProfile(QUESTIONS, randomAnswers());
    const top = rankSpecies(p, species, params)[0].species;
    for (const w of sharedTraits(p, top, 3)) {
      total++;
      if ((w.you >= 5) !== (w.them >= 5) && Math.abs(w.you - w.them) > 2) wrongSide++;
    }
  }
  check('"in common" tags name traits the taker actually shares', wrongSide / total < 0.05, `${wrongSide}/${total} clearly on opposite sides`);
}

// 7. Size shown in the "At a glance" box: weight is split off without truncating numbers
{
  const cut = (s) => s.replace(/\s*(,|;|\band\b)\s*[a-z ~]*\d[\d.,–+\- ]*\s*(kg|g|t|tonnes?|lb)\+?(\s*\([^)]*\))?$/i, ''); // same rule as app.js
  const broken = species.filter((s) => { const v = cut(s.size); return !v.trim() || /\d,$/.test(v) || /\d,\d/.test(s.size) && !v.includes(s.size.match(/\d,\d+/)[0]) && !/kg|tonne/.test(s.size.slice(s.size.indexOf(s.size.match(/\d,\d+/)[0]))); });
  check('size text survives the weight split for every species', !broken.length, broken.map((s) => s.id).join(', '));
}

// 8. Data the field guide relies on
{
  const noGroups = species.filter((s) => !s.groups?.suborder || !s.groups?.habitat || !s.groups?.diet);
  check('every species has taxonomy, habitat and diet groups', !noGroups.length, noGroups.map((s) => s.id).join(', '));
  const ids = new Set();
  const dup = species.filter((s) => ids.has(s.id) || !ids.add(s.id));
  check('species ids are unique', !dup.length);
  const files = new Map();
  for (const s of species) if (s.image && !s.image.genusOnly) files.set(s.image.file, [...(files.get(s.image.file) || []), s.id]);
  const shared = [...files.values()].filter((v) => v.length > 1);
  check('no two species show the same own photo', !shared.length, shared.map((v) => v.join('+')).join(', '));
  const noCredit = species.filter((s) => s.image && (!s.image.artist || !s.image.license));
  check('every photo has an author and a licence', !noCredit.length, noCredit.map((s) => s.id).join(', '));
}

console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
