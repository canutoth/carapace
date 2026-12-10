// precomputes what the cloudflare worker needs to predict, so it never runs calibrate (about
// 300 ms of cpu, the free plan allows 10 ms per request): the species slimmed to what the model
// reads, and the base params with hubness offsets. wrangler runs this before every dev and deploy
// usage: node scripts/build-worker-data.mjs

import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { QUESTIONS } from '../public/js/questions.js';
import { calibrate, train } from '../public/js/model.js';
import { ROOT, loadSpecies, isMain } from './lib/paths.mjs';

export const WORKER_DATA = join(ROOT, 'worker', 'generated', 'model-base.json');

export function workerData(species = loadSpecies()) {
  const hub = calibrate(QUESTIONS, species);
  return {
    species: species.map(({ id, traits, region, category }) => ({ id, traits, region, category })),
    params: { ...train(QUESTIONS, species, [], { hub }), updatedAt: 0 },
  };
}

if (isMain(import.meta)) {
  const data = workerData();
  mkdirSync(join(ROOT, 'worker', 'generated'), { recursive: true });
  writeFileSync(WORKER_DATA, JSON.stringify(data));
  console.log(`Wrote worker/generated/model-base.json (${data.species.length} species, model v${data.params.version})`);
}
