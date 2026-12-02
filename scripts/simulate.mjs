// Diagnostics for the decision model (see docs/DESIGN.md §4 for how to read them).
// 1) Reachability: a "perfect impersonator" of each species answers every question with the
//    option closest to that species' biology. Is that species ranked #1 / top-3?
// 2) Noisy impersonators: like (1) but 30% of answers are random — closer to real humans.
// 3) Random takers: how concentrated are results when answers carry no signal at all?
// 4) Agreement: for random takers, how many species are closer on traits alone than the
//    winner? (0 = the winner is also the trait-closest; preferences only break near-ties.)
// Usage: node scripts/simulate.mjs [--hub 0.8] [--gamma 0.3] [--kappa 0.35] [--random 5000] [--misses]
import { readFileSync } from 'node:fs';
import { QUESTIONS } from '../public/js/questions.js';
import { buildProfile, rankSpecies, defaultParams, calibrate } from '../public/js/model.js';

const species = JSON.parse(readFileSync(new URL('../public/data/species.json', import.meta.url)));
const arg = (name, def) => { const i = process.argv.indexOf(name); return i > 0 ? Number(process.argv[i + 1]) : def; };
const params = defaultParams();
params.gamma = arg('--gamma', params.gamma);
params.kappa = arg('--kappa', params.kappa);
const strength = arg('--hub', 0.8);
if (strength > 0) params.hub = calibrate(QUESTIONS, species, { strength, params });

let seed = 99;
const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);

function impersonate(s, noise = 0) {
  return QUESTIONS.map((q) => {
    if (rand() < noise) return Math.floor(rand() * q.options.length);
    let best = 0, bestCost = Infinity;
    q.options.forEach((o, k) => {
      const ts = Object.entries(o.t || {});
      let cost = ts.length ? ts.reduce((a, [t, v]) => a + (v - s.traits[t]) ** 2, 0) / ts.length : 30;
      if (o.r) cost -= (o.r[s.region] || 0) * 60;
      if (o.k) cost -= (o.k[s.category] || 0) * 40;
      if (cost < bestCost) { bestCost = cost; best = k; }
    });
    return best;
  });
}
const rankOf = (s, answers) => rankSpecies(buildProfile(QUESTIONS, answers), species, params).findIndex((r) => r.species.id === s.id);

let top1 = 0, top3 = 0; const misses = [];
for (const s of species) {
  const pos = rankOf(s, impersonate(s));
  if (pos === 0) top1++;
  if (pos < 3) top3++; else misses.push(`${s.common} (rank ${pos + 1})`);
}
let n1 = 0, nCat = 0;
for (const s of species) {
  const ranked = rankSpecies(buildProfile(QUESTIONS, impersonate(s, 0.3)), species, params);
  if (ranked.slice(0, 10).some((r) => r.species.id === s.id)) n1++;
  if (ranked[0].species.category === s.category) nCat++;
}
const pct = (a) => `${(100 * a / species.length).toFixed(1)}%`;
console.log(`hub strength ${strength} · gamma ${params.gamma} · kappa ${params.kappa}`);
console.log(`Perfect impersonators: top-1 ${pct(top1)}, top-3 ${pct(top3)}`);
console.log(`Noisy (30% random) impersonators: own species in top-10 ${pct(n1)}, right family group ${pct(nCat)}`);
if (process.argv.includes('--misses')) console.log(misses.join('\n'));

const N = arg('--random', 3000);
const counts = {};
const closer = [];
for (let i = 0; i < N; i++) {
  const a = QUESTIONS.map((q) => Math.floor(rand() * q.options.length));
  const ranked = rankSpecies(buildProfile(QUESTIONS, a), species, params);
  const win = ranked[0];
  counts[win.species.id] = (counts[win.species.id] || 0) + 1;
  closer.push(ranked.filter((r) => r.parts.dist < win.parts.dist).length);
}
closer.sort((x, y) => x - y);
const q = (f) => closer[Math.floor(f * (closer.length - 1))];
const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
const H = -sorted.reduce((h, [, c]) => h + (c / N) * Math.log2(c / N), 0);
console.log(`Random takers (${N}): ${sorted.length} distinct winners, entropy ${H.toFixed(2)} bits (max ${Math.log2(species.length).toFixed(2)}); most common ${sorted[0][0]} ${(100 * sorted[0][1] / N).toFixed(1)}%`);
const byCat = {};
for (const [id, c] of sorted) { const cat = species.find((s) => s.id === id).category; byCat[cat] = (byCat[cat] || 0) + c; }
console.log('  by group:', Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(100 * v / N).toFixed(0)}%`).join(', '));
console.log(`Agreement: species closer on traits than the winner: median ${q(0.5)}, 90th pct ${q(0.9)}, max ${closer[closer.length - 1]}`);
