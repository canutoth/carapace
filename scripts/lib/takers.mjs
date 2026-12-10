// synthetic quiz takers for the simulator and the checks

import { QUESTIONS } from '../../public/js/questions.js';

export const randomAnswers = (rand, questions = QUESTIONS) => questions.map((q) => Math.floor(rand() * q.options.length));

// how much a region / family vote is worth vs the trait fit when picking an answer
const REGION_PULL = 60;
const FAMILY_PULL = 40;
const NO_TRAITS_COST = 30;

// the option a species would pick: closest trait targets, pulled toward its own region/family votes
export function bestOptionFor(s, q) {
  let best = 0, bestCost = Infinity;
  q.options.forEach((o, k) => {
    const targets = Object.entries(o.t || {});
    let cost = targets.length ? targets.reduce((a, [t, v]) => a + (v - s.traits[t]) ** 2, 0) / targets.length : NO_TRAITS_COST;
    if (o.r) cost -= (o.r[s.region] || 0) * REGION_PULL;
    if (o.k) cost -= (o.k[s.category] || 0) * FAMILY_PULL;
    if (cost < bestCost) { bestCost = cost; best = k; }
  });
  return best;
}

// a "perfect impersonator" of the species, with a share of answers replaced by random ones
export function impersonate(s, rand, noise = 0, questions = QUESTIONS) {
  return questions.map((q) => (rand() < noise ? Math.floor(rand() * q.options.length) : bestOptionFor(s, q)));
}
