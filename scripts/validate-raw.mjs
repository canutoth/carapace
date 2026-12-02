// Validate one or more data/raw/*.json species files against docs/DATA_SCHEMA.md.
// Usage: node scripts/validate-raw.mjs data/raw/sea.json [more files...]
import { readFileSync } from 'node:fs';

export const TRAITS = ['aquatic', 'roaming', 'size', 'longevity', 'boldness', 'sociality', 'carnivory',
  'nocturnal', 'adaptability', 'armor', 'quirk', 'energy', 'warmth', 'ancient'];
export const CATEGORIES = ['sea', 'tortoise', 'pond-box', 'asian-river', 'mud-musk', 'snapping', 'softshell',
  'side-neck-austral', 'side-neck-afro', 'prehistoric'];
export const STATUSES = ['CR', 'EN', 'VU', 'NT', 'LC', 'DD', 'NE', 'EX', 'FOSSIL'];
export const REGIONS = ['na', 'sa', 'eu', 'af', 'md', 'as', 'au', 'oc'];
const STRING_FIELDS = ['id', 'common', 'scientific', 'family', 'range', 'habitat', 'size', 'diet', 'lifespan',
  'description', 'funFact', 'wiki', 'tagline', 'personality', 'growth'];

export function validateSpecies(s, where = '') {
  const errs = [];
  const e = (m) => errs.push(`${where}${s && s.id ? ` [${s.id}]` : ''}: ${m}`);
  if (!s || typeof s !== 'object') { e('not an object'); return errs; }
  for (const f of STRING_FIELDS) if (typeof s[f] !== 'string' || !s[f].trim()) e(`missing/empty string field "${f}"`);
  if (s.id && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(s.id)) e('id must be kebab-case');
  if (s.scientific && s.id) {
    const expect = s.scientific.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (expect !== s.id) e(`id should be "${expect}"`);
  }
  if (!CATEGORIES.includes(s.category)) e(`bad category "${s.category}"`);
  if (!STATUSES.includes(s.status)) e(`bad status "${s.status}"`);
  if (!REGIONS.includes(s.region)) e(`bad region "${s.region}"`);
  if (typeof s.extinct !== 'boolean') e('extinct must be boolean');
  if (s.extinct !== (s.status === 'EX' || s.status === 'FOSSIL')) e('extinct must be true exactly when status is EX or FOSSIL');
  if (s.status === 'FOSSIL' && s.category !== 'prehistoric') e('FOSSIL species belong in category "prehistoric"');
  if (s.category === 'prehistoric' && s.status !== 'FOSSIL') e('prehistoric category requires status FOSSIL');
  if (s.extinct && (typeof s.era !== 'string' || !s.era.trim())) e('extinct species need an "era" string');
  if (!s.extinct && s.era !== null) e('living species must have era: null');
  if (!Array.isArray(s.strengths) || s.strengths.length !== 3 || s.strengths.some((x) => typeof x !== 'string' || !x.trim()))
    e('strengths must be an array of 3 non-empty strings');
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

if (import.meta.url === `file://${process.argv[1]}`) {
  const files = process.argv.slice(2);
  if (!files.length) { console.error('usage: node scripts/validate-raw.mjs <file.json>...'); process.exit(2); }
  let errors = [];
  const ids = new Map();
  for (const f of files) {
    let arr;
    try { arr = JSON.parse(readFileSync(f, 'utf8')); } catch (err) { errors.push(`${f}: invalid JSON: ${err.message}`); continue; }
    if (!Array.isArray(arr)) { errors.push(`${f}: top level must be an array`); continue; }
    arr.forEach((s, i) => {
      errors = errors.concat(validateSpecies(s, `${f}#${i}`));
      if (s && s.id) {
        if (ids.has(s.id)) errors.push(`${f}: duplicate id "${s.id}" (also in ${ids.get(s.id)})`);
        ids.set(s.id, f);
      }
    });
    console.log(`${f}: ${arr.length} species`);
  }
  if (errors.length) { console.error(errors.join('\n')); console.error(`\n${errors.length} problem(s)`); process.exit(1); }
  console.log('OK');
}
