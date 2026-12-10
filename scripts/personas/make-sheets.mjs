// step 1 of the persona experiment: picks the target species and writes the inputs the persona
// writers and quiz takers (llm agents) work from
//   data/personas/targets.json        pid -> expected species
//   data/personas/brief-<k>.json      what the bio writers see for each persona (no species name)
//   data/personas/quiz-sheet.md       the 67 questions, options lettered in on screen order
// usage: node scripts/personas/make-sheets.mjs [--count 300] [--batches 4]

import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { BASE_QUESTIONS as QUESTIONS, CHAPTERS } from '../../public/js/questions.js';
import { TRAITS, TRAIT_LABELS } from '../../public/js/model.js';
import { REGIONS } from '../../public/js/catalog.js';
import { optionOrder } from '../../public/js/option-order.js';
import { lcg, shuffle } from '../../public/js/lib/rng.js';
import { loadSpecies, numArg } from '../lib/paths.mjs';
import { PERSONA_DIR, LETTERS } from './lib.mjs';

const COUNT = numArg('--count', 300);
const BATCHES = numArg('--batches', 4);
const SEED = 4242;

const species = loadSpecies();
const picked = shuffle([...species], lcg(SEED)).slice(0, COUNT);
const pid = (i) => `p${String(i + 1).padStart(3, '0')}`;

// strip the turtle so the writer gets the temperament, not the animal
const deTurtle = (text) => text.replace(/\bLike (the|a|an) [^,]+, /g, '').replace(/turtles?|tortoises?|terrapins?|shell/gi, '…');

const brief = (s, i) => ({
  pid: pid(i),
  traits: Object.fromEntries(TRAITS.map((t) => [t, `${s.traits[t]}/10 (0 = ${TRAIT_LABELS[t][0]}, 10 = ${TRAIT_LABELS[t][1]})`])),
  affinity: REGIONS[s.region],
  temperament: deTurtle(`${s.tagline}. ${s.personality} Strengths: ${s.strengths.join('; ')}. Weak spot: ${s.growth}`),
});

mkdirSync(PERSONA_DIR, { recursive: true });
writeFileSync(join(PERSONA_DIR, 'targets.json'), JSON.stringify(picked.map((s, i) => ({ pid: pid(i), species: s.id })), null, 1));
const briefs = picked.map(brief);
const per = Math.ceil(briefs.length / BATCHES);
for (let k = 0; k < BATCHES; k++) {
  writeFileSync(join(PERSONA_DIR, `brief-${k + 1}.json`), JSON.stringify(briefs.slice(k * per, (k + 1) * per), null, 1));
}

const sheet = ['# Carapace quiz: answer sheet', '', 'Answer every question with exactly one letter.', ''];
let chapter = null;
QUESTIONS.forEach((q, i) => {
  if (q.chapter !== chapter) {
    chapter = q.chapter;
    sheet.push(`## ${CHAPTERS.find((c) => c.id === chapter).title}`, '');
  }
  sheet.push(`${i + 1}. ${q.text}`);
  optionOrder(q).forEach((k, pos) => sheet.push(`   ${LETTERS[pos]}) ${q.options[k].label}`));
  sheet.push('');
});
writeFileSync(join(PERSONA_DIR, 'quiz-sheet.md'), sheet.join('\n'));

const byCat = picked.reduce((m, s) => ((m[s.category] = (m[s.category] || 0) + 1), m), {});
console.log(`${picked.length} personas in ${BATCHES} brief files`, byCat);
