// app wide state, filled once at boot and read by the views

import { defaultParams } from './model.js';

export const state = {
  species: [],
  byId: new Map(),
  params: defaultParams(),
  stats: { total: 0, counts: {}, comments: {}, feedback: 0 },
};

export function setSpecies(list) {
  state.species = list;
  state.byId = new Map(list.map((s) => [s.id, s]));
}

export const matchCount = (id) => state.stats.counts[id] || 0;
export const commentCount = (id) => state.stats.comments[id] || 0;

// keep the local counters in step after this visitor adds a result or a comment
export function countResult(id) {
  state.stats.total++;
  state.stats.counts[id] = matchCount(id) + 1;
}

export function countComment(id) {
  state.stats.comments[id] = commentCount(id) + 1;
}
