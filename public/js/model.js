// The Carapace decision model.
// Shared by the browser (to compute results) and the server (to log + learn from feedback).
//
// 1. Every species has a 14-trait biological profile (0–10), a region and a category.
// 2. Every answer option nudges the quiz-taker toward target trait values (`t`),
//    and may vote for regions (`r`) or catalog categories (`k`).
// 3. The taker's profile is a confidence-weighted average of those targets.
// 4. Each species gets an importance-weighted trait distance. Stated region/family
//    preferences and a learned per-species bias shrink that distance by a bounded
//    factor (they nudge, they can't override biology). The ranking and the match
//    percentage shown to people both come from this one effective distance, so a
//    higher percentage always means a higher rank.
// 5. Feedback ("does this fit?" + "actually I'm more of a…") is replayed by the
//    server as pairwise ranking updates that re-tune the importance weights,
//    affinities and biases — so the quiz gets better the more people use it.

export const TRAITS = ['aquatic', 'roaming', 'size', 'longevity', 'boldness', 'sociality', 'carnivory',
  'nocturnal', 'adaptability', 'armor', 'quirk', 'energy', 'warmth', 'ancient'];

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

export const REGIONS = {
  na: 'North America', sa: 'Central & South America', eu: 'Europe & Mediterranean', af: 'Africa',
  md: 'Madagascar & Indian Ocean', as: 'Asia', au: 'Australasia', oc: 'Open Ocean',
};

export const CATEGORIES = {
  sea: { name: 'Sea Turtles', blurb: 'Ocean wanderers that cross entire seas and return to the beach where they hatched.' },
  tortoise: { name: 'Tortoises', blurb: 'Land-dwelling, dome-shelled, long-lived — from palm-sized to colossal.' },
  'pond-box': { name: 'Pond, Box & Map Turtles', blurb: 'The basking sliders, painted turtles, map turtles and hinged box turtles of the New World and Europe.' },
  'asian-river': { name: 'River, Leaf & Box Turtles', blurb: 'The Geoemydidae: Asian box turtles, leaf turtles, river terrapins and their Neotropical cousins.' },
  'mud-musk': { name: 'Mud & Musk Turtles', blurb: 'Small, scrappy bottom-walkers famous for their pungent defensive musk.' },
  snapping: { name: 'Snapping & Big-headed Turtles', blurb: 'Ambush predators with formidable jaws, rugged shells and attitude.' },
  softshell: { name: 'Softshells & Pig-nose', blurb: 'Pancake-flat, leathery-shelled speedsters with snorkel noses.' },
  'side-neck-austral': { name: 'Austro-American Side-necks', blurb: 'Chelidae: snake-necks, matamatas and their kin, folding their necks sideways.' },
  'side-neck-afro': { name: 'Afro-American Side-necks', blurb: 'Helmeted, hinged and river side-necks from Africa, Madagascar and the Amazon.' },
  prehistoric: { name: 'Prehistoric Turtles', blurb: 'Every shell has a backstory: stem turtles, sea giants and horned tanks from deep time.' },
};

export const STATUS = {
  CR: 'Critically Endangered', EN: 'Endangered', VU: 'Vulnerable', NT: 'Near Threatened', LC: 'Least Concern',
  DD: 'Data Deficient', NE: 'Not Evaluated', EX: 'Extinct', FOSSIL: 'Known from fossils',
};

// Region and family preferences multiply the trait distance by exp(-γ·share) and
// exp(-κ·share), share ∈ [0,1]. At these values, a taker whose every family vote went to
// one group gets that group's distances cut by about 30%: enough to break ties among
// similar turtles, not enough to beat a clearly closer one. Chosen by sweep (DESIGN.md §3.3).
export const GAMMA = 0.3;
export const KAPPA = 0.35;
const EPS = 0.25; // keeps log(distance) finite for a perfect match
const BETA_MAX = 0.6; // learned per-species bias: at most ×1.8 on the distance

export function defaultParams() {
  const alpha = {};
  for (const t of TRAITS) alpha[t] = 1;
  return { version: 3, alpha, beta: {}, hub: {}, gamma: GAMMA, kappa: KAPPA, trainedOn: 0 };
}

// Bayesian-style prior: every taker starts at the average turtle (mean of all species),
// worth PRIOR_WEIGHT answers. Without it, traits that answers only ever push *up*
// (e.g. "ancient") would drift high for neutral takers. "Ancient" gets a stronger,
// lower prior: being matched with a fossil should take several deliberate answers.
export const PRIOR = {
  aquatic: 6.2, roaming: 3.7, size: 4.8, longevity: 5.5, boldness: 3.8, sociality: 3.7, carnivory: 4.9,
  nocturnal: 4.1, adaptability: 4.3, armor: 5.3, quirk: 4.7, energy: 4.4, warmth: 7.5, ancient: 1,
};
const PRIOR_WEIGHT = { ancient: 3 };

/** Turn answers (array of option indices, -1/null = skipped) into a profile. */
export function buildProfile(questions, answers) {
  const sum = {}, wsum = {}, regions = {}, cats = {}, obs = {};
  for (const t of TRAITS) { const w = PRIOR_WEIGHT[t] ?? 1; sum[t] = PRIOR[t] * w; wsum[t] = w; obs[t] = 0; }
  questions.forEach((q, i) => {
    const a = answers[i];
    if (a == null || a < 0 || !q.options[a]) return;
    const o = q.options[a];
    const w = o.w ?? 1;
    for (const [t, target] of Object.entries(o.t || {})) { sum[t] += target * w; wsum[t] += w; obs[t] += w; }
    for (const [r, v] of Object.entries(o.r || {})) regions[r] = (regions[r] || 0) + v;
    for (const [k, v] of Object.entries(o.k || {})) cats[k] = (cats[k] || 0) + v;
  });
  const u = {}, conf = {};
  for (const t of TRAITS) {
    u[t] = sum[t] / wsum[t];
    conf[t] = 1 - Math.exp(-(obs[t] + 0.5) / 2.5); // saturating confidence in [0,1), from real answers
  }
  return { u, conf, regions: normalize(regions), cats: normalize(cats) };
}

function normalize(obj) {
  const total = Object.values(obj).reduce((a, b) => a + b, 0);
  const out = {};
  for (const [k, v] of Object.entries(obj)) out[k] = total ? v / total : 0;
  return out;
}

/** Score parts for one species — exposed so the trainer can take gradients. */
export function scoreParts(profile, s, params) {
  let num = 0, den = 0;
  const sq = {};
  for (const t of TRAITS) {
    const wt = params.alpha[t] * profile.conf[t];
    const d = profile.u[t] - s.traits[t];
    sq[t] = d * d;
    num += wt * sq[t];
    den += wt;
  }
  const dist = den ? num / den : 0;
  const reg = profile.regions[s.region] || 0;
  const cat = profile.cats[s.category] || 0;
  const bias = (params.beta[s.id] || 0) + (params.hub?.[s.id] || 0);
  const lift = params.gamma * reg + params.kappa * cat + bias;
  const eff = (dist + EPS) * Math.exp(-lift); // effective distance after preferences and bias
  const score = -Math.log(dist + EPS) + lift; // = -log(eff): rank by effective distance
  return { score, dist, eff, sq, den, reg, cat };
}

/** Rank all species. Returns [{species, score, p, parts}] sorted best-first. */
export function rankSpecies(profile, species, params) {
  const rows = species.map((s) => ({ species: s, parts: scoreParts(profile, s, params) }));
  const max = Math.max(...rows.map((r) => r.parts.score));
  let z = 0;
  for (const r of rows) { r.e = Math.exp(r.parts.score - max); z += r.e; }
  for (const r of rows) { r.score = r.parts.score; r.p = r.e / z; delete r.e; }
  rows.sort((a, b) => b.score - a.score || a.species.id.localeCompare(b.species.id));
  return rows;
}

/** Match percentage shown to people. Built from the same effective distance that ranks
 *  species, so it always agrees with the order: an average 1-point gap per trait ≈ 90%,
 *  2 points ≈ 80%, 3 points ≈ 70%. */
export function matchPercent(row) {
  return Math.min(99, Math.max(1, Math.round(100 - Math.sqrt(row.parts.eff) * 10)));
}

/** Traits where the taker and the species agree most (for "why you got this"). */
export function sharedTraits(profile, s, n = 3) {
  return TRAITS.filter((t) => profile.conf[t] > 0.3)
    .map((t) => ({ t, gap: Math.abs(profile.u[t] - s.traits[t]), pole: Math.abs(s.traits[t] - 5) }))
    .sort((a, b) => (a.gap - a.pole * 0.35) - (b.gap - b.pole * 0.35))
    .slice(0, n)
    .map(({ t }) => ({ trait: t, label: TRAIT_LABELS[t][s.traits[t] >= 5 ? 1 : 0], you: profile.u[t], them: s.traits[t] }));
}

/**
 * Hubness correction (cf. CSLS in nearest-neighbour retrieval): species whose traits sit
 * near the centre of trait space would otherwise "win" for many vague profiles. We score
 * every species against a fixed, seeded set of reference takers (random answers) and give
 * each species an offset equal to minus its excess average score. Deterministic, so the
 * browser and the server agree.
 */
export function calibrate(questions, species, { n = 600, strength = 0.8, params = defaultParams() } = {}) {
  let seed = 12345;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const base = { ...params, hub: {}, beta: {} };
  const total = new Map(species.map((s) => [s.id, 0]));
  for (let i = 0; i < n; i++) {
    const answers = questions.map((q) => Math.floor(rand() * q.options.length));
    const profile = buildProfile(questions, answers);
    for (const s of species) total.set(s.id, total.get(s.id) + scoreParts(profile, s, base).score);
  }
  const mean = [...total.values()].reduce((a, b) => a + b, 0) / (species.length * n);
  const hub = {};
  for (const [id, t] of total) hub[id] = -strength * (t / n - mean);
  return hub;
}

/**
 * Learn parameters by replaying feedback.
 * Each feedback: { answers, predicted, chosen|null, rating 1–5 }.
 * - chosen ≠ predicted  → pairwise update so chosen outranks predicted.
 * - rating ≥ 4          → pairwise update so predicted outranks the runner-up.
 * - rating ≤ 2 (no pick)→ push predicted's bias down a little.
 */
export function train(questions, species, feedback, { epochs = 4, lr = 0.02, hub = {} } = {}) {
  const params = defaultParams();
  params.hub = hub;
  const byId = new Map(species.map((s) => [s.id, s]));
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
  const usable = feedback.filter((f) => byId.has(f.predicted) && Array.isArray(f.answers));
  const profiles = usable.map((f) => buildProfile(questions, f.answers));

  const pairStep = (profile, win, lose, eta) => {
    const pw = scoreParts(profile, win, params), pl = scoreParts(profile, lose, params);
    const margin = pw.score - pl.score;
    const g = 1 / (1 + Math.exp(margin)); // logistic loss gradient magnitude
    if (g < 1e-3) return;
    for (const t of TRAITS) {
      // score = -log(dist + EPS) + …  →  d(score)/d(alpha_t) = -conf_t * (sq_t - dist) / (den * (dist + EPS))
      const dw = -profile.conf[t] * (pw.sq[t] - pw.dist) / (pw.den * (pw.dist + EPS));
      const dl = -profile.conf[t] * (pl.sq[t] - pl.dist) / (pl.den * (pl.dist + EPS));
      params.alpha[t] = clamp(params.alpha[t] + eta * g * (dw - dl) * 4, 0.25, 4);
    }
    params.gamma = clamp(params.gamma + eta * g * (pw.reg - pl.reg), 0, 1);
    params.kappa = clamp(params.kappa + eta * g * (pw.cat - pl.cat), 0, 1);
    params.beta[win.id] = clamp((params.beta[win.id] || 0) + eta * g * 2, -BETA_MAX, BETA_MAX);
    params.beta[lose.id] = clamp((params.beta[lose.id] || 0) - eta * g, -BETA_MAX, BETA_MAX);
  };

  for (let ep = 0; ep < epochs; ep++) {
    usable.forEach((f, i) => {
      const profile = profiles[i];
      const pred = byId.get(f.predicted);
      if (f.chosen && f.chosen !== f.predicted && byId.has(f.chosen)) {
        pairStep(profile, byId.get(f.chosen), pred, lr * 3);
      } else if (f.rating >= 4) {
        const ranked = rankSpecies(profile, species, params);
        const runner = ranked.find((r) => r.species.id !== pred.id);
        if (runner) pairStep(profile, pred, runner.species, lr * (f.rating - 3));
      } else if (f.rating && f.rating <= 2) {
        params.beta[pred.id] = clamp((params.beta[pred.id] || 0) - lr * (3 - f.rating), -BETA_MAX, BETA_MAX);
      }
    });
    // gentle pull back toward the prior so a few loud votes can't take over
    for (const t of TRAITS) params.alpha[t] += 0.05 * (1 - params.alpha[t]);
    for (const k of Object.keys(params.beta)) params.beta[k] *= 0.98;
  }
  params.trainedOn = usable.length;
  return params;
}
