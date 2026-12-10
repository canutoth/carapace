// step 3 of the persona experiment: score the model on the llm personas, give each one the
// feedback that persona would give, and fit better option targets from it
//
// each persona was written from one species (its expected turtle) and then took the quiz blind.
// feedback is what that persona would say on the result page:
//   got its own species -> 5 turtles
//   got a near twin     -> 4
//   got something off   -> 1 to 3 + "actually im more of a <expected>"
//
// usage:
//   node scripts/personas/fit.mjs            score the shipped model, by quiz style, plus worst misses
//   node scripts/personas/fit.mjs --cv       5 fold cross validation of every tuning strategy
//   node scripts/personas/fit.mjs --hyper    which gamma/kappa/hub the grid picks, per fold
//   node scripts/personas/fit.mjs --write    fit on all personas and write public/js/tuning.js

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BASE_QUESTIONS, QUESTIONS, applyTuning } from '../../public/js/questions.js';
import { OPTION_TUNING } from '../../public/js/tuning.js';
import { TRAITS, PRIOR, defaultParams, buildProfile, rankSpecies, calibrate, train, HUB_STRENGTH } from '../../public/js/model.js';
import { hashString } from '../../public/js/lib/rng.js';
import { ROOT, loadSpecies, numArg, isMain } from '../lib/paths.mjs';
import { loadPersonas } from './lib.mjs';

const species = loadSpecies();
const byId = new Map(species.map((s) => [s.id, s]));
export const { personas, invalid } = loadPersonas();
const FOLDS = 5;
const RIDGE = numArg('--ridge', 0.5);
const PRIOR_WEIGHT = { ancient: 3 }; // same as model.js
const TUNING_FILE = join(ROOT, 'public', 'js', 'tuning.js');

// ---------- the simulated persona feedback ----------

// rms trait gap between two species, 0 = identical shell-prints
const traitGap = (a, b) => Math.sqrt(TRAITS.reduce((acc, t) => acc + (a.traits[t] - b.traits[t]) ** 2, 0) / TRAITS.length);

export function personaFeedback(persona, predictedId) {
  const expected = byId.get(persona.expected);
  if (predictedId === expected.id) return { rating: 5, chosen: null };
  const gap = traitGap(expected, byId.get(predictedId));
  const rating = gap <= 1 ? 4 : gap <= 1.6 ? 3 : gap <= 2.3 ? 2 : 1;
  return { rating, chosen: rating <= 3 ? expected.id : null };
}

// ---------- scoring ----------

export const makeParams = (questions, { gamma, kappa, hub = HUB_STRENGTH } = {}) => {
  const p = defaultParams();
  if (gamma != null) p.gamma = gamma;
  if (kappa != null) p.kappa = kappa;
  p.hub = calibrate(questions, species, { strength: hub, params: p });
  return p;
};

export function evaluate(questions, params, group) {
  const m = { n: group.length, top1: 0, top3: 0, top10: 0, family: 0, rr: 0, rating: 0, gap: 0, ranks: [] };
  for (const p of group) {
    const ranked = rankSpecies(buildProfile(questions, p.answers), species, params);
    const rank = ranked.findIndex((r) => r.species.id === p.expected);
    const top = ranked[0].species;
    m.top1 += rank === 0;
    m.top3 += rank < 3;
    m.top10 += rank < 10;
    m.family += top.category === byId.get(p.expected).category;
    m.rr += 1 / (rank + 1);
    m.rating += personaFeedback(p, top.id).rating;
    m.gap += traitGap(top, byId.get(p.expected));
    m.ranks.push(rank + 1);
  }
  m.ranks.sort((a, b) => a - b);
  return m;
}

const fmtPct = (x, n) => `${((100 * x) / n).toFixed(1)}%`.padStart(6);
export const header = `${'strategy'.padEnd(34)} top-1  top-3 top-10 family   MRR  median  rating  gap`;
export function row(label, m) {
  const median = m.ranks[Math.floor(m.ranks.length / 2)];
  return `${label.padEnd(34)}${fmtPct(m.top1, m.n)} ${fmtPct(m.top3, m.n)} ${fmtPct(m.top10, m.n)} ${fmtPct(m.family, m.n)} ${(m.rr / m.n).toFixed(3)} ${String(median).padStart(6)} ${(m.rating / m.n).toFixed(2).padStart(7)} ${(m.gap / m.n).toFixed(2).padStart(4)}`;
}

// sums metric objects from several folds
export function merge(list) {
  const out = { n: 0, top1: 0, top3: 0, top10: 0, family: 0, rr: 0, rating: 0, gap: 0, ranks: [] };
  for (const m of list) {
    for (const k of ['n', 'top1', 'top3', 'top10', 'family', 'rr', 'rating', 'gap']) out[k] += m[k];
    out.ranks.push(...m.ranks);
  }
  out.ranks.sort((a, b) => a - b);
  return out;
}

// ---------- fitting option targets ----------

// small dense solver for the ridge normal equations (gaussian elimination, partial pivoting)
function solve(A, b) {
  const n = b.length;
  const M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    [M[c], M[piv]] = [M[piv], M[c]];
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  const x = Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let acc = M[r][n];
    for (let k = r + 1; k < n; k++) acc -= M[r][k] * x[k];
    x[r] = acc / M[r][r];
  }
  return x;
}

// for each trait, the profile value is linear in the targets of the options that touch it:
//   u_t = (prior_t * w0 + sum of chosen targets) / (w0 + number of chosen options touching t)
// so we pick targets that make u_t land on the expected species trait, by ridge regression
// pulled toward the hand written targets (lambda = how hard). keeps the quiz structure intact,
// only the numbers move, and never outside 0-10
export function fitTargets(group, lambda = RIDGE) {
  const tuning = {};
  for (const t of TRAITS) {
    const slots = []; // [question, option] pairs that target trait t
    BASE_QUESTIONS.forEach((q, i) => q.options.forEach((o, k) => { if (o.t?.[t] != null) slots.push([i, k]); }));
    const index = new Map(slots.map(([i, k], j) => [`${i}:${k}`, j]));
    const n = slots.length;
    const AtA = Array.from({ length: n }, () => Array(n).fill(0));
    const Atb = Array(n).fill(0);
    const w0 = PRIOR_WEIGHT[t] ?? 1;
    for (const p of group) {
      const touched = [];
      let den = w0;
      p.answers.forEach((a, i) => {
        const j = index.get(`${i}:${a}`);
        if (j == null) return;
        const w = BASE_QUESTIONS[i].options[a].w ?? 1;
        touched.push([j, w]);
        den += w;
      });
      if (!touched.length) continue;
      const target = byId.get(p.expected).traits[t] - (w0 * PRIOR[t]) / den;
      for (const [j, wj] of touched) {
        Atb[j] += (wj / den) * target;
        for (const [k, wk] of touched) AtA[j][k] += (wj / den) * (wk / den);
      }
    }
    const x0 = slots.map(([i, k]) => BASE_QUESTIONS[i].options[k].t[t]);
    for (let j = 0; j < n; j++) { AtA[j][j] += lambda; Atb[j] += lambda * x0[j]; }
    const x = solve(AtA, Atb);
    slots.forEach(([i, k], j) => {
      const v = Math.round(Math.min(10, Math.max(0, x[j])) * 10) / 10;
      if (Math.abs(v - x0[j]) < 0.05) return;
      tuning[i] ??= { text: BASE_QUESTIONS[i].text, options: {} };
      (tuning[i].options[k] ??= {})[t] = v;
    });
  }
  return tuning;
}

// grid search of the region/family weights and hub strength, best mean reciprocal rank wins
const GRID = { gamma: [0.15, 0.3, 0.45, 0.6], kappa: [0.2, 0.35, 0.5, 0.7], hub: [0.6, 0.8, 1.0] };
function fitHyper(questions, group) {
  let best = null;
  for (const hub of GRID.hub) {
    const hubOffsets = calibrate(questions, species, { strength: hub });
    for (const gamma of GRID.gamma) {
      for (const kappa of GRID.kappa) {
        const params = { ...defaultParams(), gamma, kappa, hub: hubOffsets };
        const mrr = evaluate(questions, params, group).rr;
        if (!best || mrr > best.mrr) best = { mrr, gamma, kappa, hub };
      }
    }
  }
  return best;
}

// what the live server would learn from these personas feedback
function onlineParams(questions, params, group, betaMode) {
  const feedback = group.map((p) => {
    const predicted = rankSpecies(buildProfile(questions, p.answers), species, params)[0].species.id;
    return { answers: p.answers, predicted, ...personaFeedback(p, predicted) };
  });
  return train(questions, species, feedback, { hub: params.hub, betaMode });
}

// ---------- modes ----------

export const foldOf = (p) => hashString(p.pid) % FOLDS;

function crossValidate() {
  const strategies = {
    'hand written (current)': () => ({ questions: BASE_QUESTIONS, params: makeParams(BASE_QUESTIONS) }),
    ...Object.fromEntries(['full', 'demote', 'off'].map((mode) => [`+ online learning (beta ${mode})`, (trainSet) => {
      const params = makeParams(BASE_QUESTIONS);
      return { questions: BASE_QUESTIONS, params: onlineParams(BASE_QUESTIONS, params, trainSet, mode) };
    }])),
    '+ grid gamma/kappa/hub': (trainSet) => {
      const h = fitHyper(BASE_QUESTIONS, trainSet);
      return { questions: BASE_QUESTIONS, params: makeParams(BASE_QUESTIONS, h) };
    },
    ...Object.fromEntries([0.1, 0.25, 0.5, 1, 2].map((lambda) => [`fitted targets (ridge ${lambda})`, (trainSet) => {
      const questions = applyTuning(BASE_QUESTIONS, fitTargets(trainSet, lambda));
      return { questions, params: makeParams(questions) };
    }])),
    [`fitted targets + grid (ridge ${RIDGE})`]: (trainSet) => {
      const questions = applyTuning(BASE_QUESTIONS, fitTargets(trainSet));
      return { questions, params: makeParams(questions, fitHyper(questions, trainSet)) };
    },
    [`fitted targets + online demote (ridge ${RIDGE})`]: (trainSet) => {
      const questions = applyTuning(BASE_QUESTIONS, fitTargets(trainSet));
      return { questions, params: onlineParams(questions, makeParams(questions), trainSet, 'demote') };
    },
  };
  console.log(`${FOLDS}-fold cross validation over ${personas.length} personas (each fold scored on personas it never saw)\n`);
  console.log(header);
  for (const [label, fit] of Object.entries(strategies)) {
    const folds = [];
    for (let f = 0; f < FOLDS; f++) {
      const trainSet = personas.filter((p) => foldOf(p) !== f);
      const testSet = personas.filter((p) => foldOf(p) === f);
      const { questions, params } = fit(trainSet);
      folds.push(evaluate(questions, params, testSet));
    }
    console.log(row(label, merge(folds)));
  }
}

function report() {
  const shippedTuned = Object.keys(OPTION_TUNING.questions).length > 0;
  const params = makeParams(QUESTIONS);
  console.log(`${personas.length} personas (${invalid} invalid answer sheets skipped), scoring the shipped model\n`);
  console.log(header);
  console.log(row('all personas', evaluate(QUESTIONS, params, personas)));
  for (const style of [...new Set(personas.map((p) => p.style))].sort()) {
    const group = personas.filter((p) => p.style === style);
    console.log(row(`  quiz style: ${style} (${group.length})`, evaluate(QUESTIONS, params, group)));
  }
  if (shippedTuned) console.log(row('hand written targets, same data', evaluate(BASE_QUESTIONS, makeParams(BASE_QUESTIONS), personas)));
  const feedback = personas.map((p) => personaFeedback(p, rankSpecies(buildProfile(QUESTIONS, p.answers), species, params)[0].species.id));
  const dist = [1, 2, 3, 4, 5].map((r) => `${r}★ ${feedback.filter((f) => f.rating === r).length}`).join('  ');
  console.log(`\npersona feedback: ${dist}  ·  "actually im more of a…" picks: ${feedback.filter((f) => f.chosen).length}`);
  const misses = personas.map((p) => {
    const ranked = rankSpecies(buildProfile(QUESTIONS, p.answers), species, params);
    return { p, top: ranked[0].species, rank: ranked.findIndex((r) => r.species.id === p.expected) + 1 };
  }).sort((a, b) => b.rank - a.rank).slice(0, 8);
  console.log('\nworst misses:');
  for (const { p, top, rank } of misses) console.log(`  ${p.pid} wanted ${byId.get(p.expected).common} (rank ${rank}), got ${top.common} [${p.style}]`);
}

function write() {
  const tuning = fitTargets(personas);
  const changed = Object.values(tuning).reduce((n, q) => n + Object.values(q.options).reduce((m, o) => m + Object.keys(o).length, 0), 0);
  const body = `// fitted option targets, generated by scripts/personas/fit.mjs --write from ${personas.length} llm personas. dont edit by hand
// ridge ${RIDGE} toward the hand written targets in questions.js, ${changed} targets moved
export const OPTION_TUNING = ${JSON.stringify({ ridge: RIDGE, personas: personas.length, questions: tuning }, null, 1)};
`;
  writeFileSync(TUNING_FILE, body);
  console.log(`wrote ${changed} fitted targets to public/js/tuning.js`);
}

// which gamma/kappa/hub the grid picks per fold and on everything, to see if the choice is stable
function hyper() {
  for (let f = 0; f <= FOLDS; f++) {
    const group = f < FOLDS ? personas.filter((p) => foldOf(p) !== f) : personas;
    const questions = applyTuning(BASE_QUESTIONS, fitTargets(group));
    const { gamma, kappa, hub, mrr } = fitHyper(questions, group);
    console.log(`${f < FOLDS ? `fold ${f + 1}` : 'all   '}  gamma ${gamma}  kappa ${kappa}  hub ${hub}  (train MRR ${(mrr / group.length).toFixed(3)})`);
  }
}

if (isMain(import.meta)) {
  if (process.argv.includes('--cv')) crossValidate();
  else if (process.argv.includes('--hyper')) hyper();
  else if (process.argv.includes('--write')) write();
  else report();
}
