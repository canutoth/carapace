// shared bits for the persona experiments: loading the persona data and turning letters into answers

import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { BASE_QUESTIONS } from '../../public/js/questions.js';
import { optionOrder } from '../../public/js/option-order.js';
import { ROOT, readJson } from '../lib/paths.mjs';

export const PERSONA_DIR = join(ROOT, 'data', 'personas');
export const LETTERS = 'ABCDE';

// letters follow the on screen order of the hand written questions (the sheet was made from those),
// so tuning that later moves options around on screen cant scramble old answer sheets
export function lettersToAnswers(letters) {
  if (typeof letters !== 'string' || letters.length !== BASE_QUESTIONS.length) return null;
  const answers = [...letters.toUpperCase()].map((ch, i) => optionOrder(BASE_QUESTIONS[i])[LETTERS.indexOf(ch)]);
  return answers.every((a) => a != null) ? answers : null;
}

const readAll = (prefix) => readdirSync(PERSONA_DIR)
  .filter((f) => f.startsWith(prefix) && f.endsWith('.json'))
  .sort()
  .flatMap((f) => readJson(join(PERSONA_DIR, f)));

// every persona that has a target, a bio and a valid answer sheet
export function loadPersonas() {
  if (!existsSync(join(PERSONA_DIR, 'targets.json'))) throw new Error('run scripts/personas/make-sheets.mjs first');
  const targets = new Map(readJson(join(PERSONA_DIR, 'targets.json')).map((t) => [t.pid, t]));
  const bios = new Map(readAll('bios-').map((b) => [b.pid, b]));
  const out = [];
  let invalid = 0;
  for (const a of readAll('answers-')) {
    const answers = lettersToAnswers(a.answers);
    const t = targets.get(a.pid);
    if (!answers || !t) { invalid++; continue; }
    out.push({ pid: a.pid, expected: t.species, style: bios.get(a.pid)?.style || 'normal', answers });
  }
  return { personas: out, invalid };
}
