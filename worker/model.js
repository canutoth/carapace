// the model on cloudflare: predicts only. training replays every feedback row (about 0.7 s of cpu
// per 1000 rows), too much for the free plans 10 ms, so scripts/cf-retrain.mjs trains offline and
// stores the params in d1. this picks them up, with the hubness offsets from the build

import { buildProfile, rankSpecies, MODEL_VERSION } from '../public/js/model.js';
import BASE from './generated/model-base.json';

const PARAMS_TTL = 60_000; // how long an isolate keeps params before rereading d1

export function createWorkerModel({ store, questions }) {
  let cached = null;
  let loadedAt = 0;

  async function getParams() {
    if (cached && Date.now() - loadedAt < PARAMS_TTL) return cached;
    const stored = await store.loadParams().catch(() => null);
    // trained params from an older model version are ignored, and the hub always comes from
    // this build so a deploy with new species or questions never ranks with stale offsets
    cached = stored?.version === MODEL_VERSION ? { ...stored, hub: BASE.params.hub } : BASE.params;
    loadedAt = Date.now();
    return cached;
  }

  return {
    getParams,
    feedbackAdded() {}, // picked up by the next offline retrain
    async predict(answers) {
      const params = await getParams();
      return rankSpecies(buildProfile(questions, answers), BASE.species, params)[0].species.id;
    },
    speciesIds: new Set(BASE.species.map((s) => s.id)),
  };
}
