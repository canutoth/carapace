// Validate data/details/<group>.json against docs/DETAILS_SCHEMA.md and its raw counterpart.
// Usage: node scripts/validate-details.mjs data/details/<group>.json [more...]
import { readFileSync, existsSync } from 'node:fs';
import { basename, join, dirname } from 'node:path';

const PARAS = ['appearance', 'behavior', 'reproduction', 'conservation'];
const SHORT = ['weight', 'population', 'clutch'];
const LISTS = { dietItems: [2, 7], habitats: [2, 5], threats: [0, 8] };

export function validateDetail(id, d, where = '') {
  const errs = [];
  const e = (m) => errs.push(`${where} [${id}]: ${m}`);
  if (!d || typeof d !== 'object') { e('entry must be an object'); return errs; }
  for (const f of PARAS) {
    if (typeof d[f] !== 'string' || d[f].trim().length < 60) e(`"${f}" must be a paragraph (≥ 60 chars)`);
  }
  for (const f of SHORT) if (typeof d[f] !== 'string' || !d[f].trim()) e(`"${f}" must be a non-empty string`);
  for (const [f, [lo, hi]] of Object.entries(LISTS)) {
    const v = d[f];
    if (!Array.isArray(v) || v.length < lo || v.length > hi || v.some((x) => typeof x !== 'string' || !x.trim()))
      e(`"${f}" must be an array of ${lo}–${hi} non-empty strings`);
  }
  const known = new Set([...PARAS, ...SHORT, ...Object.keys(LISTS)]);
  for (const k of Object.keys(d)) if (!known.has(k)) e(`unknown field "${k}"`);
  return errs;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let errors = [];
  for (const f of process.argv.slice(2)) {
    let obj;
    try { obj = JSON.parse(readFileSync(f, 'utf8')); } catch (err) { errors.push(`${f}: invalid JSON: ${err.message}`); continue; }
    if (!obj || Array.isArray(obj) || typeof obj !== 'object') { errors.push(`${f}: top level must be an object keyed by id`); continue; }
    const raw = join(dirname(f), '..', 'raw', basename(f));
    if (existsSync(raw)) {
      const ids = JSON.parse(readFileSync(raw, 'utf8')).map((s) => s.id);
      const missing = ids.filter((id) => !(id in obj));
      const extra = Object.keys(obj).filter((id) => !ids.includes(id));
      if (missing.length) errors.push(`${f}: missing entries for ${missing.length} ids: ${missing.join(', ')}`);
      if (extra.length) errors.push(`${f}: ids not in ${raw}: ${extra.join(', ')}`);
    }
    for (const [id, d] of Object.entries(obj)) errors = errors.concat(validateDetail(id, d, f));
    console.log(`${f}: ${Object.keys(obj).length} entries`);
  }
  if (errors.length) { console.error(errors.join('\n')); console.error(`\n${errors.length} problem(s)`); process.exit(1); }
  console.log('OK');
}
