// Merge + validate data/raw/*.json → public/data/species.json, attaching a
// Wikipedia/Wikimedia Commons photo (with author + licence) to each species.
// Usage: node scripts/build-data.mjs [--no-images]
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateSpecies } from './validate-raw.mjs';
import { validateDetail } from './validate-details.mjs';
import { FAMILIES, taxonOf, habitatGroup, dietGroup } from '../public/js/groups.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RAW = join(ROOT, 'data', 'raw');
const OUT = join(ROOT, 'public', 'data', 'species.json');
const CACHE = join(ROOT, 'data', 'image-cache.json');
const UA = 'CarapaceTurtleQuiz/1.0 (local build script)';

const species = [];
const errors = [];
const seen = new Set();
for (const f of readdirSync(RAW).filter((f) => f.endsWith('.json')).sort()) {
  const arr = JSON.parse(readFileSync(join(RAW, f), 'utf8'));
  for (const s of arr) {
    errors.push(...validateSpecies(s, f));
    if (seen.has(s.id)) { console.warn(`! duplicate ${s.id} in ${f} — keeping the first`); continue; }
    seen.add(s.id);
    species.push(s);
  }
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }

const cache = existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, 'utf8')) : {};

async function api(params, host = 'en.wikipedia.org') {
  const url = `https://${host}/w/api.php?` + new URLSearchParams({ format: 'json', formatversion: '2', origin: '*', ...params });
  const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
  for (let attempt = 0; attempt < 7; attempt++) {
    await sleep(1200); // be polite: at most ~1 request/second
    const r = await fetch(url, { headers: { 'User-Agent': UA, 'Api-User-Agent': UA } });
    if (r.ok) return r.json();
    const wait = (Number(r.headers.get('retry-after')) || 10 * (attempt + 1)) * 1000;
    console.warn(`  Wikipedia API ${r.status}, waiting ${wait / 1000}s…`);
    await sleep(wait);
  }
  throw new Error('Wikipedia API failed: ' + url);
}

/** titles → { title: { file, thumb, page } } (follows redirects). */
async function pageImages(titles) {
  const out = {};
  for (let i = 0; i < titles.length; i += 50) {
    const batch = titles.slice(i, i + 50);
    const j = await api({ action: 'query', prop: 'pageimages', piprop: 'thumbnail|name', pithumbsize: '800', redirects: '1', titles: batch.join('|') });
    const map = new Map(batch.map((t) => [t, t]));
    for (const n of j.query?.normalized || []) for (const [k, v] of map) if (v === n.from) map.set(k, n.to);
    for (const rd of j.query?.redirects || []) for (const [k, v] of map) if (v === rd.from) map.set(k, rd.to);
    const pages = new Map((j.query?.pages || []).map((p) => [p.title, p]));
    for (const [orig, resolved] of map) {
      const p = pages.get(resolved);
      if (p && !p.missing && p.thumbnail && p.pageimage) out[orig] = { file: p.pageimage, thumb: p.thumbnail.source, page: p.title };
      else if (p && !p.missing) out[orig] = { page: p.title };
    }
  }
  return out;
}

async function fileCredits(files) {
  const out = {};
  for (let i = 0; i < files.length; i += 50) {
    const batch = files.slice(i, i + 50);
    const j = await api({ action: 'query', prop: 'imageinfo', iiprop: 'extmetadata', iiextmetadatafilter: 'Artist|LicenseShortName|LicenseUrl', titles: batch.map((f) => 'File:' + f).join('|') });
    for (const p of j.query?.pages || []) {
      const md = p.imageinfo?.[0]?.extmetadata || {};
      const strip = (h) => (h || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
      out[p.title.replace(/^File:/, '').replace(/ /g, '_')] = {
        artist: strip(md.Artist?.value).slice(0, 120) || 'Unknown author',
        license: strip(md.LicenseShortName?.value) || 'See source',
        licenseUrl: md.LicenseUrl?.value || null,
      };
    }
  }
  return out;
}

/**
 * Second chance for species whose Wikipedia article has no photo of their own (we either
 * borrowed the genus article's photo or have none): look on Wikimedia Commons, first in
 * the species' own category, then for files whose name contains the scientific name.
 * Maps, range charts, stamps, eggs and vector drawings are skipped. Each species is only
 * tried once (`commonsTried`), so rebuilding stays fast and polite.
 */
const SKIP_FILE = /map|distribution|range|stamp|\begg|\.svg$|\.tiff?$|\.pdf$|\.djvu$|\.webm$|\.ogv$|\.gif$/i;
async function commonsPhoto(sci, rejected) {
  const ok = (title) => !SKIP_FILE.test(title) && title.replace(/^File:/, '').replace(/ /g, '_') !== rejected;
  const cat = await api({ action: 'query', list: 'categorymembers', cmtype: 'file', cmlimit: '30', cmtitle: `Category:${sci}` }, 'commons.wikimedia.org');
  let files = (cat.query?.categorymembers || []).map((m) => m.title).filter(ok);
  if (!files.length) {
    const found = await api({ action: 'query', list: 'search', srnamespace: '6', srlimit: '20', srsearch: `intitle:"${sci}"` }, 'commons.wikimedia.org');
    const name = sci.toLowerCase();
    files = (found.query?.search || []).map((m) => m.title).filter((t) => ok(t) && t.toLowerCase().includes(name));
  }
  // prefer photographs (JPEG) over other raster images
  files.sort((a, b) => Number(/\.jpe?g$/i.test(b)) - Number(/\.jpe?g$/i.test(a)));
  if (!files.length) return null;
  const info = await api({ action: 'query', prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: '960', iiextmetadatafilter: 'Artist|LicenseShortName|LicenseUrl', titles: files[0] }, 'commons.wikimedia.org');
  const ii = info.query?.pages?.[0]?.imageinfo?.[0];
  if (!ii?.thumburl) return null;
  const md = ii.extmetadata || {};
  const strip = (h) => (h || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
  return {
    file: files[0].replace(/^File:/, '').replace(/ /g, '_'), thumb: ii.thumburl,
    credit: { artist: strip(md.Artist?.value).slice(0, 120) || 'Unknown author', license: strip(md.LicenseShortName?.value) || 'See source', licenseUrl: md.LicenseUrl?.value || null },
  };
}

if (!process.argv.includes('--no-images')) {
  const todo = species.filter((s) => !(s.id in cache));
  if (todo.length) {
    console.log(`Looking up photos for ${todo.length} species…`);
    const first = await pageImages([...new Set(todo.map((s) => s.wiki))]);
    const needSci = todo.filter((s) => !first[s.wiki]?.thumb);
    const second = await pageImages([...new Set(needSci.map((s) => s.scientific))]);
    const needGenus = needSci.filter((s) => !second[s.scientific]?.thumb);
    const third = await pageImages([...new Set(needGenus.map((s) => s.scientific.split(' ')[0]))]);
    for (const s of todo) {
      const page = first[s.wiki]?.page || second[s.scientific]?.page || null;
      let hit = first[s.wiki]?.thumb ? first[s.wiki] : second[s.scientific]?.thumb ? second[s.scientific] : null;
      let genusOnly = false;
      const g = third[s.scientific.split(' ')[0]];
      if (!hit && g?.thumb) { hit = g; genusOnly = true; }
      cache[s.id] = { page: page || hit?.page || null, file: hit?.file || null, thumb: hit?.thumb || null, genusOnly };
    }
    const files = [...new Set(Object.values(cache).filter((c) => c.file && !c.credit).map((c) => c.file))];
    const credits = await fileCredits(files);
    for (const c of Object.values(cache)) if (c.file && !c.credit) c.credit = credits[c.file.replace(/ /g, '_')] || null;
    mkdirSync(dirname(CACHE), { recursive: true });
    writeFileSync(CACHE, JSON.stringify(cache, null, 1));
  }
  // Photos checked by eye and found to show the wrong species (or unusable figures). They are
  // dropped, never offered again by the Commons search, and the species gets a fresh search.
  const REJECTED_PHOTOS = {
    'heosemys-spinosa': 'Asian_leaf_turtle_(Cyclemys_dentata)_(6707223935).jpg', // file is labelled Cyclemys dentata
    'podocnemis-erythrocephala': 'A_butterfly_feeding_on_the_tears_of_a_turtle_in_Ecuador.jpg', // Ecuador is outside its range
    'amyda-ornata': 'Ba_ba_nuôi_thịt_ở_Gò_Vấp.jpg', // farmed softshells, most likely Pelodiscus sinensis
    'malayemys-macrocephala': 'Parasite180056-fig5A_Placobdelloides_siamensis_(Glossiphoniidae).png', // parasite-study figure of a dead specimen
  };
  const underscored = (f) => String(f || '').replace(/ /g, '_');
  for (const [id, file] of Object.entries(REJECTED_PHOTOS)) {
    const c = cache[id];
    if (c && underscored(c.file) === file) {
      Object.assign(c, { file: null, thumb: null, credit: null, genusOnly: false, commonsTried: false, commons: null, rejected: file });
      console.log(`  ${id}: rejected photo ${file}`);
    }
  }
  writeFileSync(CACHE, JSON.stringify(cache, null, 1));

  // Two species can end up with the same Wikipedia photo (e.g. after a taxonomic split, the old
  // article's photo shows only one of them). Keep it for the species named in the file name
  // (scientific epithet or common name); the others are treated like a borrowed genus photo
  // and get a Commons search of their own.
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
    for (const s of group) {
      if (s === keep) continue;
      Object.assign(cache[s.id], { genusOnly: true, sharedWith: keep.id, commonsTried: false });
      console.log(`  ${s.scientific}: shares ${file} with ${keep.scientific}; keeping it for ${keep.scientific} only`);
    }
  }
  writeFileSync(CACHE, JSON.stringify(cache, null, 1));
  const fromCommons = species.filter((s) => cache[s.id] && (!cache[s.id].thumb || cache[s.id].genusOnly) && !cache[s.id].commonsTried);
  if (fromCommons.length) {
    console.log(`Looking on Wikimedia Commons for ${fromCommons.length} species without a photo of their own…`);
    let found = 0;
    for (const s of fromCommons) {
      const hit = await commonsPhoto(s.scientific, cache[s.id].rejected).catch((e) => { console.warn(`  ${s.scientific}: ${e.message}`); return null; });
      cache[s.id].commonsTried = true;
      cache[s.id].commons = hit;
      if (hit) { found++; console.log(`  ✓ ${s.scientific}: ${hit.file}`); }
      writeFileSync(CACHE, JSON.stringify(cache, null, 1)); // save as we go, so an interruption loses nothing
    }
    console.log(`Commons: found candidate photos for ${found} of ${fromCommons.length}`);
  }
}

// Field-guide details (data/details/*.json) are written one file per species so the
// quiz/catalog payload stays small; species pages fetch their own file on demand.
const DETAILS_IN = join(ROOT, 'data', 'details');
const DETAILS_OUT = join(ROOT, 'public', 'data', 'details');
const details = {};
if (existsSync(DETAILS_IN)) {
  for (const f of readdirSync(DETAILS_IN).filter((f) => f.endsWith('.json'))) {
    const obj = JSON.parse(readFileSync(join(DETAILS_IN, f), 'utf8'));
    for (const [id, d] of Object.entries(obj)) {
      const errs = validateDetail(id, d, f);
      if (errs.length) { console.warn(errs.join('\n')); continue; }
      details[id] = d;
    }
  }
}
mkdirSync(DETAILS_OUT, { recursive: true });

// Photo choice per species: its own Wikipedia photo, else a Commons photo that no other species
// uses (rejects plates showing two species and re-labelled duplicates), else the genus photo.
const usage = new Map();
const bump = (f) => f && usage.set(f.replace(/ /g, '_'), (usage.get(f.replace(/ /g, '_')) || 0) + 1);
for (const s of species) {
  const c = cache[s.id] || {};
  if (c.thumb) bump(c.file);
  if (c.commons) bump(c.commons.file);
}
let commonsUsed = 0, commonsRejected = 0;
for (const s of species) {
  const c = cache[s.id];
  if (!c?.commons) continue;
  if (usage.get(c.commons.file) === 1) { Object.assign(c, { file: c.commons.file, thumb: c.commons.thumb, credit: c.commons.credit, genusOnly: false, source: 'commons' }); commonsUsed++; }
  else commonsRejected++;
}
if (commonsUsed || commonsRejected) console.log(`Commons photos: ${commonsUsed} used, ${commonsRejected} rejected as shared with another species`);

const out = species.map((s) => {
  const c = cache[s.id] || {};
  if (details[s.id]) writeFileSync(join(DETAILS_OUT, `${s.id}.json`), JSON.stringify(details[s.id]));
  return {
    ...s,
    hasDetails: !!details[s.id],
    groups: { suborder: taxonOf(s).suborder, habitat: habitatGroup(s), diet: dietGroup(s) },
    wikiUrl: c.page ? 'https://en.wikipedia.org/wiki/' + encodeURIComponent(c.page.replace(/ /g, '_')) : null,
    image: c.thumb ? { src: c.thumb, file: c.file, genusOnly: !!c.genusOnly, ...(c.credit || {}) } : null,
  };
});
const unmapped = [...new Set(species.map((s) => s.family).filter((f) => !FAMILIES[f]))];
if (unmapped.length) console.warn(`! families missing from public/js/groups.js (filed as stem turtles): ${unmapped.join(', ')}`);
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(out));
const withImg = out.filter((s) => s.image).length;
const byCat = out.reduce((m, s) => ((m[s.category] = (m[s.category] || 0) + 1), m), {});
console.log(`Wrote ${out.length} species → public/data/species.json (${withImg} with photos, ${Object.keys(details).length} with full profiles)`);
console.log(byCat);
