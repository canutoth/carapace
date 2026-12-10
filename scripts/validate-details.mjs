// validates data/details/<group>.json against docs/DETAILS_SCHEMA.md and its raw counterpart
// usage: node scripts/validate-details.mjs data/details/*.json

import { existsSync } from 'node:fs';
import { basename, join, dirname } from 'node:path';
import { readJson, isMain } from './lib/paths.mjs';

const PARAGRAPHS = ['appearance', 'behavior', 'reproduction', 'conservation'];
const SHORT = ['weight', 'population', 'clutch'];
const LISTS = { dietItems: [2, 7], habitats: [2, 5], threats: [0, 8] }; // [min, max] items
const MIN_PARAGRAPH = 60;
const KNOWN = new Set([...PARAGRAPHS, ...SHORT, ...Object.keys(LISTS)]);
const isText = (x) => typeof x === 'string' && !!x.trim();

export function validateDetail(id, d, where = '') {
  const errs = [];
  const e = (msg) => errs.push(`${where} [${id}]: ${msg}`);
  if (!d || typeof d !== 'object') { e('entry must be an object'); return errs; }
  for (const f of PARAGRAPHS) if (typeof d[f] !== 'string' || d[f].trim().length < MIN_PARAGRAPH) e(`"${f}" must be a paragraph (≥ ${MIN_PARAGRAPH} chars)`);
  for (const f of SHORT) if (!isText(d[f])) e(`"${f}" must be a non-empty string`);
  for (const [f, [lo, hi]] of Object.entries(LISTS)) {
    const v = d[f];
    if (!Array.isArray(v) || v.length < lo || v.length > hi || !v.every(isText)) e(`"${f}" must be an array of ${lo}–${hi} non-empty strings`);
  }
  for (const k of Object.keys(d)) if (!KNOWN.has(k)) e(`unknown field "${k}"`);
  return errs;
}

// every species in the matching raw file needs an entry, and nothing extra
function coverageErrors(file, entries) {
  const raw = join(dirname(file), '..', 'raw', basename(file));
  if (!existsSync(raw)) return [];
  const ids = readJson(raw).map((s) => s.id);
  const errs = [];
  const missing = ids.filter((id) => !(id in entries));
  const extra = Object.keys(entries).filter((id) => !ids.includes(id));
  if (missing.length) errs.push(`${file}: missing entries for ${missing.length} ids: ${missing.join(', ')}`);
  if (extra.length) errs.push(`${file}: ids not in ${raw}: ${extra.join(', ')}`);
  return errs;
}

if (isMain(import.meta)) {
  const errors = [];
  for (const f of process.argv.slice(2)) {
    let entries;
    try { entries = readJson(f); } catch (err) { errors.push(`${f}: invalid JSON: ${err.message}`); continue; }
    if (!entries || Array.isArray(entries) || typeof entries !== 'object') { errors.push(`${f}: top level must be an object keyed by id`); continue; }
    errors.push(...coverageErrors(f, entries));
    for (const [id, d] of Object.entries(entries)) errors.push(...validateDetail(id, d, f));
    console.log(`${f}: ${Object.keys(entries).length} entries`);
  }
  if (errors.length) { console.error(errors.join('\n')); console.error(`\n${errors.length} problem(s)`); process.exit(1); }
  console.log('OK');
}
