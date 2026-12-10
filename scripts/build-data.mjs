// merges + validates data/raw/*.json into public/data/species.json, attaching a wikipedia or
// wikimedia commons photo (with author + licence) to each species, and writes one details file per species
// usage: node scripts/build-data.mjs [--no-images]

import { writeFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { validateSpecies } from './validate-raw.mjs';
import { validateDetail } from './validate-details.mjs';
import { FAMILIES, taxonOf, habitatGroup, dietGroup } from '../public/js/groups.js';
import { RAW_DIR, DETAILS_DIR, DETAILS_OUT, IMAGE_CACHE, SPECIES_FILE, readJson } from './lib/paths.mjs';
import { pageImages, fileCredits, commonsPhoto, underscored } from './lib/wikimedia.mjs';

// photos checked by eye and found to show the wrong species (or unusable figures). theyre dropped,
// never offered again by the commons search, and the species gets a fresh search
const REJECTED_PHOTOS = {
  'heosemys-spinosa': 'Asian_leaf_turtle_(Cyclemys_dentata)_(6707223935).jpg', // file is labelled cyclemys dentata
  'podocnemis-erythrocephala': 'A_butterfly_feeding_on_the_tears_of_a_turtle_in_Ecuador.jpg', // ecuador is outside its range
  'amyda-ornata': 'Ba_ba_nuôi_thịt_ở_Gò_Vấp.jpg', // farmed softshells, most likely pelodiscus sinensis
  'malayemys-macrocephala': 'Parasite180056-fig5A_Placobdelloides_siamensis_(Glossiphoniidae).png', // parasite study figure of a dead specimen
};

const jsonFiles = (dir) => readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
const genusOf = (s) => s.scientific.split(' ')[0];

function loadRawSpecies() {
  const species = [];
  const errors = [];
  const seen = new Set();
  for (const f of jsonFiles(RAW_DIR)) {
    for (const s of readJson(join(RAW_DIR, f))) {
      errors.push(...validateSpecies(s, f));
      if (seen.has(s.id)) { console.warn(`! duplicate ${s.id} in ${f} — keeping the first`); continue; }
      seen.add(s.id);
      species.push(s);
    }
  }
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
  return species;
}

// field guide details, invalid entries are skipped with a warning
function loadDetails() {
  const details = {};
  if (!existsSync(DETAILS_DIR)) return details;
  for (const f of jsonFiles(DETAILS_DIR)) {
    for (const [id, d] of Object.entries(readJson(join(DETAILS_DIR, f)))) {
      const errs = validateDetail(id, d, f);
      if (errs.length) console.warn(errs.join('\n'));
      else details[id] = d;
    }
  }
  return details;
}

const saveCache = (cache) => {
  mkdirSync(dirname(IMAGE_CACHE), { recursive: true });
  writeFileSync(IMAGE_CACHE, JSON.stringify(cache, null, 1));
};

// new species: try their wikipedia article, then the scientific name, then borrow the genus photo
async function lookupNewSpecies(species, cache) {
  const todo = species.filter((s) => !(s.id in cache));
  if (!todo.length) return;
  console.log(`Looking up photos for ${todo.length} species…`);
  const byArticle = await pageImages([...new Set(todo.map((s) => s.wiki))]);
  const needSci = todo.filter((s) => !byArticle[s.wiki]?.thumb);
  const bySci = await pageImages([...new Set(needSci.map((s) => s.scientific))]);
  const needGenus = needSci.filter((s) => !bySci[s.scientific]?.thumb);
  const byGenus = await pageImages([...new Set(needGenus.map(genusOf))]);
  for (const s of todo) {
    const own = byArticle[s.wiki]?.thumb ? byArticle[s.wiki] : bySci[s.scientific]?.thumb ? bySci[s.scientific] : null;
    const genus = byGenus[genusOf(s)];
    const hit = own || (genus?.thumb ? genus : null);
    const page = byArticle[s.wiki]?.page || bySci[s.scientific]?.page || hit?.page || null;
    cache[s.id] = { page, file: hit?.file || null, thumb: hit?.thumb || null, genusOnly: !own && !!hit };
  }
  const files = [...new Set(Object.values(cache).filter((c) => c.file && !c.credit).map((c) => c.file))];
  const credits = await fileCredits(files);
  for (const c of Object.values(cache)) if (c.file && !c.credit) c.credit = credits[underscored(c.file)] || null;
  saveCache(cache);
}

function applyRejections(cache) {
  for (const [id, file] of Object.entries(REJECTED_PHOTOS)) {
    const c = cache[id];
    if (c && underscored(c.file) === file) {
      Object.assign(c, { file: null, thumb: null, credit: null, genusOnly: false, commonsTried: false, commons: null, rejected: file });
      console.log(`  ${id}: rejected photo ${file}`);
    }
  }
}

// two species can end up with the same wikipedia photo (like after a taxonomic split, the old
// articles photo shows only one of them). keep it for the species named in the file name
// (epithet or common name), the others are treated like a borrowed genus photo and get a commons search
function dedupeSharedPhotos(species, cache) {
  const norm = (x) => String(x || '').toLowerCase().replace(/[^a-z]+/g, ' ').trim();
  const byFile = new Map();
  for (const s of species) {
    const c = cache[s.id];
    if (c?.thumb && !c.genusOnly && c.file) byFile.set(c.file, [...(byFile.get(c.file) || []), s]);
  }
  for (const [file, group] of byFile) {
    if (group.length < 2) continue;
    const name = norm(file);
    const score = (s) => (name.includes(norm(s.scientific.split(' ')[1])) ? 2 : 0) + (name.includes(norm(s.common)) ? 1 : 0);
    const keep = [...group].sort((a, b) => score(b) - score(a))[0];
    for (const s of group.filter((x) => x !== keep)) {
      Object.assign(cache[s.id], { genusOnly: true, sharedWith: keep.id, commonsTried: false });
      console.log(`  ${s.scientific}: shares ${file} with ${keep.scientific}; keeping it for ${keep.scientific} only`);
    }
  }
}

// species with no photo of their own get one commons search each (commonsTried), so rebuilds stay fast
async function searchCommons(species, cache) {
  const todo = species.filter((s) => cache[s.id] && (!cache[s.id].thumb || cache[s.id].genusOnly) && !cache[s.id].commonsTried);
  if (!todo.length) return;
  console.log(`Looking on Wikimedia Commons for ${todo.length} species without a photo of their own…`);
  let found = 0;
  for (const s of todo) {
    const hit = await commonsPhoto(s.scientific, cache[s.id].rejected).catch((e) => { console.warn(`  ${s.scientific}: ${e.message}`); return null; });
    Object.assign(cache[s.id], { commonsTried: true, commons: hit });
    if (hit) { found++; console.log(`  ✓ ${s.scientific}: ${hit.file}`); }
    saveCache(cache); // save as we go so an interruption loses nothing
  }
  console.log(`Commons: found candidate photos for ${found} of ${todo.length}`);
}

async function refreshPhotos(species, cache) {
  await lookupNewSpecies(species, cache);
  applyRejections(cache);
  saveCache(cache);
  dedupeSharedPhotos(species, cache);
  saveCache(cache);
  await searchCommons(species, cache);
}

// per species: its own wikipedia photo, else a commons photo no other species uses (drops plates
// showing two species and relabelled duplicates), else the genus photo
function adoptCommonsPhotos(species, cache) {
  const usage = new Map();
  const bump = (f) => f && usage.set(underscored(f), (usage.get(underscored(f)) || 0) + 1);
  for (const s of species) {
    const c = cache[s.id] || {};
    if (c.thumb) bump(c.file);
    if (c.commons) bump(c.commons.file);
  }
  let used = 0, rejected = 0;
  for (const s of species) {
    const c = cache[s.id];
    if (!c?.commons) continue;
    if (usage.get(c.commons.file) === 1) {
      Object.assign(c, { file: c.commons.file, thumb: c.commons.thumb, credit: c.commons.credit, genusOnly: false, source: 'commons' });
      used++;
    } else rejected++;
  }
  if (used || rejected) console.log(`Commons photos: ${used} used, ${rejected} rejected as shared with another species`);
}

function toPublic(s, c, hasDetails) {
  return {
    ...s,
    hasDetails,
    groups: { suborder: taxonOf(s).suborder, habitat: habitatGroup(s), diet: dietGroup(s) },
    wikiUrl: c.page ? `https://en.wikipedia.org/wiki/${encodeURIComponent(underscored(c.page))}` : null,
    image: c.thumb ? { src: c.thumb, file: c.file, genusOnly: !!c.genusOnly, ...(c.credit || {}) } : null,
  };
}

const species = loadRawSpecies();
const cache = existsSync(IMAGE_CACHE) ? readJson(IMAGE_CACHE) : {};
if (!process.argv.includes('--no-images')) await refreshPhotos(species, cache);
const details = loadDetails();
adoptCommonsPhotos(species, cache);

mkdirSync(DETAILS_OUT, { recursive: true });
for (const [id, d] of Object.entries(details)) if (species.some((s) => s.id === id)) writeFileSync(join(DETAILS_OUT, `${id}.json`), JSON.stringify(d));
const out = species.map((s) => toPublic(s, cache[s.id] || {}, !!details[s.id]));

const unmapped = [...new Set(species.map((s) => s.family).filter((f) => !FAMILIES[f]))];
if (unmapped.length) console.warn(`! families missing from public/js/groups.js (filed as stem turtles): ${unmapped.join(', ')}`);
mkdirSync(dirname(SPECIES_FILE), { recursive: true });
writeFileSync(SPECIES_FILE, JSON.stringify(out));
const withPhoto = out.filter((s) => s.image).length;
const byCategory = out.reduce((m, s) => ((m[s.category] = (m[s.category] || 0) + 1), m), {});
console.log(`Wrote ${out.length} species → public/data/species.json (${withPhoto} with photos, ${Object.keys(details).length} with full profiles)`);
console.log(byCategory);
