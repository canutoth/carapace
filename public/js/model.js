// the carapace decision model
// imported as is by the browser (to show results) and the server (to log + learn), so they cant drift
//
// 1. every species has a 14 trait biological profile (0-10), a region and a category
// 2. every answer option nudges the taker toward target trait values (t) and can vote
//    for regions (r) or categories (k)
// 3. the takers profile is a confidence weighted average of those targets
// 4. each species gets an importance weighted trait distance. region/family votes and a
//    learned per species bias shrink that distance by a bounded factor, they nudge but
//    cant override biology. ranking and match % both come from this one number, so a
//    higher % always means a higher rank
// 5. feedback ("does this fit?" + "actually im more of a...") gets replayed by the server
//    as pairwise ranking updates that retune the weights, affinities and biases

import { lcg } from './lib/rng.js';

export const TRAITS = ['aquatic', 'roaming', 'size', 'longevity', 'boldness', 'sociality', 'carnivory',
  'nocturnal', 'adaptability', 'armor', 'quirk', 'energy', 'warmth', 'ancient'];

// [low pole, high pole] labels for each trait
export const TRAIT_LABELS = {
  aquatic: ['Land-lover', 'Water-baby'],
  roaming: ['Homebody', 'Globetrotter'],
  size: ['Pocket-sized', 'Larger than life'],
  longevity: ['Lives in the now', 'Plays the long game'],
  boldness: ['Gentle & shy', 'Fearless & snappy'],
  sociality: ['Lone wanderer', 'Social basker'],
  carnivory: ['Leafy grazer', 'Apex hunter'],
  nocturnal: ['Sun-seeker', 'Night owl'],
  adaptability: ['Specialist', 'Thrives anywhere'],
  armor: ['Soft-hearted', 'Fortress'],
  quirk: ['Classic', 'Gloriously weird'],
  energy: ['Unhurried', 'Turbo'],
  warmth: ['Cool-climate', 'Tropical'],
  ancient: ['Modern', 'Ancient soul'],
};

// bump when the scoring changes so browsers ignore params trained by an older server
export const MODEL_VERSION = 4;

// region and family votes multiply the distance by exp(-gamma*share) and exp(-kappa*share).
// a taker who put every region vote on one place cuts its species distances by ~45%, every
// family vote on one group by ~18%. picked on 300 llm personas (scripts/personas/fit.mjs),
// was 0.3 / 0.35 before: region votes turned out to say more than family ones
export const GAMMA = 0.6;
export const KAPPA = 0.2;
export const HUB_STRENGTH = 0.8;

const EPS = 0.25; // keeps log(distance) finite for a perfect match
const BETA_MAX = 0.6; // learned per species bias, at most x1.8 on the distance
const ALPHA_RANGE = [0.25, 4];
const AFFINITY_RANGE = [0, 1];
const CALIBRATION_SEED = 12345;

// every taker starts at the average turtle (mean of all species) worth one answer.
// without it traits that answers only ever push up (like ancient) drift high for neutral
// takers. ancient gets a stronger, lower prior: a fossil should take several deliberate answers
export const PRIOR = {
  aquatic: 6.2, roaming: 3.7, size: 4.8, longevity: 5.5, boldness: 3.8, sociality: 3.7, carnivory: 4.9,
  nocturnal: 4.1, adaptability: 4.3, armor: 5.3, quirk: 4.7, energy: 4.4, warmth: 7.5, ancient: 1,
};
const PRIOR_WEIGHT = { ancient: 3 };

const clamp = (x, [lo, hi]) => Math.min(hi, Math.max(lo, x));

export function defaultParams() {
  const alpha = Object.fromEntries(TRAITS.map((t) => [t, 1]));
  return { version: MODEL_VERSION, alpha, beta: {}, hub: {}, gamma: GAMMA, kappa: KAPPA, trainedOn: 0 };
}

// saturating confidence in [0, 1) from how much real answer weight touched a trait
const confidence = (observed) => 1 - Math.exp(-(observed + 0.5) / 2.5);

function normalize(votes) {
  const total = Object.values(votes).reduce((a, b) => a + b, 0);
  return Object.fromEntries(Object.entries(votes).map(([k, v]) => [k, total ? v / total : 0]));
}

const addVotes = (into, votes = {}) => {
  for (const [k, v] of Object.entries(votes)) into[k] = (into[k] || 0) + v;
};

// answers = option index per question, null or -1 = skipped
export function buildProfile(questions, answers) {
  const sum = {}, weight = {}, observed = {}, regions = {}, cats = {};
  for (const t of TRAITS) {
    const w = PRIOR_WEIGHT[t] ?? 1;
    sum[t] = PRIOR[t] * w;
    weight[t] = w;
    observed[t] = 0;
  }
  questions.forEach((q, i) => {
    const option = q.options[answers[i]];
    if (answers[i] == null || answers[i] < 0 || !option) return;
    const w = option.w ?? 1;
    for (const [t, target] of Object.entries(option.t || {})) {
      sum[t] += target * w;
      weight[t] += w;
      observed[t] += w;
    }
    addVotes(regions, option.r);
    addVotes(cats, option.k);
  });
  const u = {}, conf = {};
  for (const t of TRAITS) {
    u[t] = sum[t] / weight[t];
    conf[t] = confidence(observed[t]);
  }
  return { u, conf, regions: normalize(regions), cats: normalize(cats) };
}

// all the pieces of one species score, exposed so the trainer can take gradients
export function scoreParts(profile, s, params) {
  let num = 0, den = 0;
  const sq = {};
  for (const t of TRAITS) {
    const w = params.alpha[t] * profile.conf[t];
    const d = profile.u[t] - s.traits[t];
    sq[t] = d * d;
    num += w * sq[t];
    den += w;
  }
  const dist = den ? num / den : 0;
  const reg = profile.regions[s.region] || 0;
  const cat = profile.cats[s.category] || 0;
  const bias = (params.beta[s.id] || 0) + (params.hub?.[s.id] || 0);
  const lift = params.gamma * reg + params.kappa * cat + bias;
  const eff = (dist + EPS) * Math.exp(-lift); // effective distance after preferences and bias
  const score = -Math.log(dist + EPS) + lift; // = -log(eff), so ranking by score = ranking by eff
  return { score, dist, eff, sq, den, reg, cat };
}

// d(score)/d(alpha_t) for every trait, given the parts from scoreParts
export function alphaGradient(profile, parts) {
  const grad = {};
  for (const t of TRAITS) grad[t] = -profile.conf[t] * (parts.sq[t] - parts.dist) / (parts.den * (parts.dist + EPS));
  return grad;
}

// rank every species best first: [{ species, parts, score, p }] where p is a softmax prob
export function rankSpecies(profile, species, params) {
  const rows = species.map((s) => ({ species: s, parts: scoreParts(profile, s, params) }));
  const max = Math.max(...rows.map((r) => r.parts.score));
  const exps = rows.map((r) => Math.exp(r.parts.score - max));
  const z = exps.reduce((a, b) => a + b, 0);
  rows.forEach((r, i) => { r.score = r.parts.score; r.p = exps[i] / z; });
  rows.sort((a, b) => b.score - a.score || a.species.id.localeCompare(b.species.id));
  return rows;
}

// match % shown to people, from the same effective distance that ranks species.
// avg gap of 1 point per trait is ~90%, 2 points ~80%, 3 points ~70%
export function matchPercent(row) {
  return Math.min(99, Math.max(1, Math.round(100 - Math.sqrt(row.parts.eff) * 10)));
}

// traits where taker and species agree the most, for "what you have in common".
// prefers traits where the species is far from the middle so the tag actually says something
export function sharedTraits(profile, s, n = 3) {
  const POLE_BONUS = 0.35;
  return TRAITS.filter((t) => profile.conf[t] > 0.3)
    .map((t) => ({ t, gap: Math.abs(profile.u[t] - s.traits[t]), pole: Math.abs(s.traits[t] - 5) }))
    .sort((a, b) => (a.gap - a.pole * POLE_BONUS) - (b.gap - b.pole * POLE_BONUS))
    .slice(0, n)
    .map(({ t }) => ({ trait: t, label: TRAIT_LABELS[t][s.traits[t] >= 5 ? 1 : 0], you: profile.u[t], them: s.traits[t] }));
}

// hubness correction (like csls in nearest neighbour retrieval): species near the middle of
// trait space would win for lots of vague profiles. score every species against a fixed seeded
// set of random takers and offset each one by minus its excess avg score.
// deterministic so browser and server agree
export function calibrate(questions, species, { n = 600, strength = HUB_STRENGTH, params = defaultParams() } = {}) {
  const rand = lcg(CALIBRATION_SEED);
  const base = { ...params, hub: {}, beta: {} };
  const total = new Map(species.map((s) => [s.id, 0]));
  for (let i = 0; i < n; i++) {
    const answers = questions.map((q) => Math.floor(rand() * q.options.length));
    const profile = buildProfile(questions, answers);
    for (const s of species) total.set(s.id, total.get(s.id) + scoreParts(profile, s, base).score);
  }
  const mean = [...total.values()].reduce((a, b) => a + b, 0) / (species.length * n);
  return Object.fromEntries([...total].map(([id, sum]) => [id, -strength * (sum / n - mean)]));
}

// learn params by replaying feedback: [{ answers, predicted, chosen | null, rating 1-5 }]
// - chosen != predicted -> pairwise update so chosen outranks predicted
// - rating >= 4         -> pairwise update so predicted outranks the runner up
// - rating <= 2, no pick -> push predicted bias down a bit
// betaMode: 'full' lets biases go up and down, 'demote' only lets them go down (a species that
// keeps getting rejected wins less, but nothing gets boosted into a hub), 'off' learns no biases.
// demote is the default: on held out personas 'full' cut top-1 from 11% to 6% because every
// "im more of a X" made X win for everybody else too
export function train(questions, species, feedback, { epochs = 4, lr = 0.02, hub = {}, betaMode = 'demote' } = {}) {
  const params = defaultParams();
  params.hub = hub;
  const byId = new Map(species.map((s) => [s.id, s]));
  const usable = feedback.filter((f) => byId.has(f.predicted) && Array.isArray(f.answers));
  const profiles = usable.map((f) => buildProfile(questions, f.answers));
  const betaRange = { full: [-BETA_MAX, BETA_MAX], demote: [-BETA_MAX, 0], off: [0, 0] }[betaMode];
  const nudgeBeta = (id, delta) => { params.beta[id] = clamp((params.beta[id] || 0) + delta, betaRange); };

  // one logistic (ranknet style) step pushing `win` above `lose` for this profile
  const pairStep = (profile, win, lose, eta) => {
    const pw = scoreParts(profile, win, params);
    const pl = scoreParts(profile, lose, params);
    const g = 1 / (1 + Math.exp(pw.score - pl.score));
    if (g < 1e-3) return;
    const gw = alphaGradient(profile, pw);
    const gl = alphaGradient(profile, pl);
    for (const t of TRAITS) params.alpha[t] = clamp(params.alpha[t] + eta * g * (gw[t] - gl[t]) * 4, ALPHA_RANGE);
    params.gamma = clamp(params.gamma + eta * g * (pw.reg - pl.reg), AFFINITY_RANGE);
    params.kappa = clamp(params.kappa + eta * g * (pw.cat - pl.cat), AFFINITY_RANGE);
    nudgeBeta(win.id, eta * g * 2);
    nudgeBeta(lose.id, -eta * g);
  };

  for (let epoch = 0; epoch < epochs; epoch++) {
    usable.forEach((f, i) => {
      const profile = profiles[i];
      const predicted = byId.get(f.predicted);
      if (f.chosen && f.chosen !== f.predicted && byId.has(f.chosen)) {
        pairStep(profile, byId.get(f.chosen), predicted, lr * 3);
      } else if (f.rating >= 4) {
        const runner = rankSpecies(profile, species, params).find((r) => r.species.id !== predicted.id);
        if (runner) pairStep(profile, predicted, runner.species, lr * (f.rating - 3));
      } else if (f.rating && f.rating <= 2) {
        nudgeBeta(predicted.id, -lr * (3 - f.rating));
      }
    });
    // gentle pull back toward the defaults so a few loud votes cant take over
    for (const t of TRAITS) params.alpha[t] += 0.05 * (1 - params.alpha[t]);
    for (const id of Object.keys(params.beta)) params.beta[id] *= 0.98;
  }
  params.trainedOn = usable.length;
  return params;
}
