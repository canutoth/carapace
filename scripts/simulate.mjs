// diagnostics for the decision model (docs/DESIGN.md 3.3 explains how to read them)
// 1. perfect impersonators: each species answers every question with its closest option. ranked #1 / top 3?
// 2. noisy impersonators: same but 30% random answers, closer to real people
// 3. random takers: how concentrated are results when answers carry no signal?
// 4. agreement: for random takers, how many species are closer on traits alone than the winner?
//    (0 = winner is also the trait closest, preferences only broke near ties)
// usage: node scripts/simulate.mjs [--hub 0.8] [--gamma 0.3] [--kappa 0.35] [--random 3000] [--misses]

import { QUESTIONS } from '../public/js/questions.js';
import { buildProfile, rankSpecies, defaultParams, calibrate, HUB_STRENGTH } from '../public/js/model.js';
import { lcg } from '../public/js/lib/rng.js';
import { loadSpecies, numArg } from './lib/paths.mjs';
import { impersonate, randomAnswers } from './lib/takers.mjs';

const species = loadSpecies();
const params = defaultParams();
params.gamma = numArg('--gamma', params.gamma);
params.kappa = numArg('--kappa', params.kappa);
const strength = numArg('--hub', HUB_STRENGTH);
if (strength > 0) params.hub = calibrate(QUESTIONS, species, { strength, params });

const rand = lcg(99);
const rank = (answers) => rankSpecies(buildProfile(QUESTIONS, answers), species, params);
const pct = (n, of = species.length) => `${((100 * n) / of).toFixed(1)}%`;

// 1. perfect impersonators
let top1 = 0, top3 = 0;
const misses = [];
for (const s of species) {
  const pos = rank(impersonate(s, rand)).findIndex((r) => r.species.id === s.id);
  if (pos === 0) top1++;
  if (pos < 3) top3++;
  else misses.push(`${s.common} (rank ${pos + 1})`);
}

// 2. noisy impersonators
let inTop10 = 0, rightGroup = 0;
for (const s of species) {
  const ranked = rank(impersonate(s, rand, 0.3));
  if (ranked.slice(0, 10).some((r) => r.species.id === s.id)) inTop10++;
  if (ranked[0].species.category === s.category) rightGroup++;
}
console.log(`hub strength ${strength} · gamma ${params.gamma} · kappa ${params.kappa}`);
console.log(`Perfect impersonators: top-1 ${pct(top1)}, top-3 ${pct(top3)}`);
console.log(`Noisy (30% random) impersonators: own species in top-10 ${pct(inTop10)}, right family group ${pct(rightGroup)}`);
if (process.argv.includes('--misses')) console.log(misses.join('\n'));

// 3 + 4. random takers
const N = numArg('--random', 3000);
const wins = {};
const closer = [];
for (let i = 0; i < N; i++) {
  const ranked = rank(randomAnswers(rand));
  const winner = ranked[0];
  wins[winner.species.id] = (wins[winner.species.id] || 0) + 1;
  closer.push(ranked.filter((r) => r.parts.dist < winner.parts.dist).length);
}
closer.sort((a, b) => a - b);
const quantile = (f) => closer[Math.floor(f * (closer.length - 1))];
const sorted = Object.entries(wins).sort((a, b) => b[1] - a[1]);
const entropy = -sorted.reduce((h, [, c]) => h + (c / N) * Math.log2(c / N), 0);
console.log(`Random takers (${N}): ${sorted.length} distinct winners, entropy ${entropy.toFixed(2)} bits (max ${Math.log2(species.length).toFixed(2)}); most common ${sorted[0][0]} ${pct(sorted[0][1], N)}`);
const byId = new Map(species.map((s) => [s.id, s]));
const byGroup = {};
for (const [id, c] of sorted) byGroup[byId.get(id).category] = (byGroup[byId.get(id).category] || 0) + c;
console.log('  by group:', Object.entries(byGroup).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${((100 * v) / N).toFixed(0)}%`).join(', '));
console.log(`Agreement: species closer on traits than the winner: median ${quantile(0.5)}, 90th pct ${quantile(0.9)}, max ${closer[closer.length - 1]}`);
