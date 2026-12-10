// answers <-> url string. one char per question: option index or "-" for skipped

import { QUESTIONS } from './questions.js';

export const encodeAnswers = (answers) => answers.map((v) => (v == null || v < 0 ? '-' : String(v))).join('');

export function decodeAnswers(str) {
  if (!str || str.length !== QUESTIONS.length) return null;
  return [...str].map((c) => (c === '-' ? null : Number(c)));
}

export const resultHref = (speciesId, encoded, resultId) => `#/result/${speciesId}?a=${encoded}${resultId ? `&r=${resultId}` : ''}`;
