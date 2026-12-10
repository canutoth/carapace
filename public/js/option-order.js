// display order of a questions options: a shuffle seeded by the question text.
// looks random (options dont read from one extreme to the other) but its the same for
// everyone on every visit. answers are still stored by the options real index

import { lcg, hashString, shuffle } from './lib/rng.js';

const MAX_TRIES = 20;
const cache = new WeakMap(); // keyed by question object, tuned and hand written copies can differ

// true if the options would read from one extreme of the main trait to the other
function isMonotonic(q, order, trait) {
  const values = order.map((k) => q.options[k].t?.[trait]).filter((x) => x != null);
  if (values.length < 3) return false;
  const up = values.every((x, i) => !i || x >= values[i - 1]);
  const down = values.every((x, i) => !i || x <= values[i - 1]);
  return up || down;
}

export function optionOrder(q) {
  if (cache.has(q)) return cache.get(q);
  const rand = lcg(hashString(q.text) || 1);
  const mainTrait = Object.keys(q.options.find((o) => o.t)?.t || {})[0]; // the trait the question is mostly about
  let order;
  for (let tries = 0; tries < MAX_TRIES; tries++) {
    order = shuffle(q.options.map((_, k) => k), rand);
    const isIdentity = order.every((k, i) => k === i);
    if (!isMonotonic(q, order, mainTrait) && !isIdentity) break;
  }
  cache.set(q, order);
  return order;
}
