// validates data/raw/*.json species files against docs/DATA_SCHEMA.md
// usage: node scripts/validate-raw.mjs data/raw/*.json

import { TRAITS } from '../public/js/model.js';
import { CATEGORIES, REGIONS, STATUS } from '../public/js/catalog.js';
import { readJson, isMain } from './lib/paths.mjs';

const STRING_FIELDS = ['id', 'common', 'scientific', 'family', 'range', 'habitat', 'size', 'diet', 'lifespan',
  'description', 'funFact', 'wiki', 'tagline', 'personality', 'growth'];
const isText = (x) => typeof x === 'string' && !!x.trim();
const kebab = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function validateSpecies(s, where = '') {
  const errs = [];
  const e = (msg) => errs.push(`${where}${s?.id ? ` [${s.id}]` : ''}: ${msg}`);
  if (!s || typeof s !== 'object') { e('not an object'); return errs; }

  for (const f of STRING_FIELDS) if (!isText(s[f])) e(`missing/empty string field "${f}"`);
  if (s.id && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(s.id)) e('id must be kebab-case');
  if (s.scientific && s.id && kebab(s.scientific) !== s.id) e(`id should be "${kebab(s.scientific)}"`);

  if (!(s.category in CATEGORIES)) e(`bad category "${s.category}"`);
  if (!(s.status in STATUS)) e(`bad status "${s.status}"`);
  if (!(s.region in REGIONS)) e(`bad region "${s.region}"`);

  if (typeof s.extinct !== 'boolean') e('extinct must be boolean');
  if (s.extinct !== (s.status === 'EX' || s.status === 'FOSSIL')) e('extinct must be true exactly when status is EX or FOSSIL');
  if (s.status === 'FOSSIL' && s.category !== 'prehistoric') e('FOSSIL species belong in category "prehistoric"');
  if (s.category === 'prehistoric' && s.status !== 'FOSSIL') e('prehistoric category requires status FOSSIL');
  if (s.extinct && !isText(s.era)) e('extinct species need an "era" string');
  if (!s.extinct && s.era !== null) e('living species must have era: null');

  if (!Array.isArray(s.strengths) || s.strengths.length !== 3 || !s.strengths.every(isText)) e('strengths must be an array of 3 non-empty strings');
  if (!s.traits || typeof s.traits !== 'object') e('missing traits');
  else {
    for (const t of TRAITS) {
      const v = s.traits[t];
      if (!Number.isInteger(v) || v < 0 || v > 10) e(`trait "${t}" must be an integer 0–10 (got ${v})`);
    }
    for (const k of Object.keys(s.traits)) if (!TRAITS.includes(k)) e(`unknown trait "${k}"`);
  }
  if (typeof s.personality === 'string' && !/\byou/i.test(s.personality)) e('personality should be in second person ("You…")');
  return errs;
}

if (isMain(import.meta)) {
  const files = process.argv.slice(2);
  if (!files.length) { console.error('usage: node scripts/validate-raw.mjs <file.json>...'); process.exit(2); }
  const errors = [];
  const seenIn = new Map();
  for (const f of files) {
    let list;
    try { list = readJson(f); } catch (err) { errors.push(`${f}: invalid JSON: ${err.message}`); continue; }
    if (!Array.isArray(list)) { errors.push(`${f}: top level must be an array`); continue; }
    list.forEach((s, i) => {
      errors.push(...validateSpecies(s, `${f}#${i}`));
      if (!s?.id) return;
      if (seenIn.has(s.id)) errors.push(`${f}: duplicate id "${s.id}" (also in ${seenIn.get(s.id)})`);
      seenIn.set(s.id, f);
    });
    console.log(`${f}: ${list.length} species`);
  }
  if (errors.length) { console.error(errors.join('\n')); console.error(`\n${errors.length} problem(s)`); process.exit(1); }
  console.log('OK');
}
