// checks that every photo the site shows actually loads at every width it asks for, and flags
// photos whose file name doesnt mention the species (to review by eye)
// usage: node scripts/check-photos.mjs

import { CATEGORY_COVERS } from '../public/js/catalog.js';
import { PHOTO_WIDTHS, sizedPhoto } from '../public/js/ui/media.js';
import { fold } from '../public/js/lib/text.js';
import { loadSpecies } from './lib/paths.mjs';

const UA = 'CarapaceTurtleQuiz/1.0 (photo link check)';
const WORKERS = 4;
const GAP = 150; // ms between requests per worker
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const species = loadSpecies();
const byId = new Map(species.map((s) => [s.id, s]));

// same sizes photo() in ui/media.js asks for
const jobs = [];
for (const s of species) {
  if (!s.image) continue;
  jobs.push({ s, size: 'card/large', url: s.image.src });
  if (!s.image.genusOnly) jobs.push({ s, size: `thumbnail ${PHOTO_WIDTHS.thumb}px`, url: sizedPhoto(s.image.src, PHOTO_WIDTHS.thumb) });
}
for (const id of Object.values(CATEGORY_COVERS)) {
  const s = byId.get(id);
  if (s?.image) jobs.push({ s, size: `home tile ${PHOTO_WIDTHS.tile}px`, url: sizedPhoto(s.image.src, PHOTO_WIDTHS.tile) });
}

async function status(url) {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const r = await fetch(url, { method: 'HEAD', headers: { 'User-Agent': UA } });
      if (r.status === 429 || r.status >= 500) { await sleep(2000 * (attempt + 1)); continue; }
      return r.status;
    } catch { await sleep(1000); }
  }
  return 'network error';
}

const broken = [];
let done = 0;
const queue = [...jobs];
await Promise.all(Array.from({ length: WORKERS }, async () => {
  while (queue.length) {
    const j = queue.shift();
    const st = await status(j.url);
    if (st !== 200) broken.push(`${j.s.id} · ${j.size} · HTTP ${st} · ${j.url}`);
    if (++done % 100 === 0) console.log(`  checked ${done}/${jobs.length}`);
    await sleep(GAP);
  }
}));
console.log(`\n${jobs.length} image requests, ${broken.length} failed`);
broken.forEach((b) => console.log('  BROKEN', b));

// file names that mention neither the genus, the epithet nor a distinctive word of the common name
const norm = (x) => fold(x).replace(/[^a-z]+/g, ' ');
const GENERIC = ['turtle', 'tortoise', 'terrapin'];
const unclear = species.filter((s) => s.image && !s.image.genusOnly).filter((s) => {
  const file = norm(decodeURIComponent(s.image.file || ''));
  const [genus, epithet] = norm(s.scientific).trim().split(' ');
  const words = norm(s.common).trim().split(' ').filter((w) => w.length > 3 && !GENERIC.includes(w));
  return !file.includes(genus) && !(epithet && file.includes(epithet)) && !words.some((w) => file.includes(w));
});
console.log(`\n${unclear.length} photos whose file name doesn't name the species (review by eye):`);
unclear.forEach((s) => console.log(`  ${s.id} · ${s.common} · ${s.image.file}`));
