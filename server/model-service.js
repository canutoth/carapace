// owns the live model params on the node server: retrains by replaying every feedback row, debounced

import { buildProfile, rankSpecies, train, calibrate } from '../public/js/model.js';

const RETRAIN_DELAY = 1500; // ms after the last feedback

export function createModelService({ db, questions, species, log = console }) {
  const hub = calibrate(questions, species); // hubness offsets, deterministic
  let params = null;
  let timer = null;

  function retrain() {
    const started = Date.now();
    const feedback = db.allFeedback();
    params = { ...train(questions, species, feedback, { hub }), updatedAt: Date.now() };
    db.saveParams(params);
    log.log(`[model] retrained on ${feedback.length} feedback rows in ${Date.now() - started} ms`);
  }

  retrain(); // always start from the raw log, the model is a pure function of it

  return {
    getParams: () => params,
    feedbackAdded() {
      clearTimeout(timer);
      timer = setTimeout(() => {
        try { retrain(); } catch (e) { log.error('[model] training failed', e); }
      }, RETRAIN_DELAY);
    },
    // top species id for these answers with the current params
    predict: (answers) => rankSpecies(buildProfile(questions, answers), species, params)[0].species.id,
  };
}
