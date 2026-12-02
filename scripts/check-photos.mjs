// Checks that every photo the site shows actually loads, at every width the site requests,
// and flags photos whose file name doesn't mention the species (to review by eye).
// Usage: node scripts/check-photos.mjs
import { readFileSync } from 'node:fs';

const species = JSON.parse(readFileSync(new URL('../public/data/species.json', import.meta.url)));
const UA = 'CarapaceTurtleQuiz/1.0 (photo link check)';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Same size rules as photo() in public/js/app.js
const sized = (src, w) => (w ? src.replace(/\/\d+px-/, `/${w}px-`) : src);
const jobs = [];
for (const s of species) {
  if (!s.image) continue;
  jobs.push({ s, size: 'card/large', url: s.image.src });
  if (!s.image.genusOnly) jobs.push({ s, size: 'thumbnail 250px', url: sized(s.image.src, 250) });
}
const COVERS = ['chelonia-mydas', 'geochelone-elegans', 'trachemys-scripta', 'cuora-amboinensis', 'sternotherus-odoratus',
  'macrochelys-temminckii', 'carettochelys-insculpta', 'chelus-fimbriata', 'podocnemis-expansa', 'archelon-ischyros'];
for (const id of COVERS) { const s = species.find((x) => x.id === id); if (s?.image) jobs.push({ s, size: 'home tile 500px', url: sized(s.image.src, 500) }); }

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
await Promise.all(Array.from({ length: 4 }, async () => {
  while (queue.length) {
    const j = queue.shift();
    const st = await status(j.url);
    if (st !== 200) broken.push(`${j.s.id} · ${j.size} · HTTP ${st} · ${j.url}`);
    if (++done % 100 === 0) console.log(`  checked ${done}/${jobs.length}`);
    await sleep(150);
  }
}));
console.log(`\n${jobs.length} image requests, ${broken.length} failed`);
broken.forEach((b) => console.log('  BROKEN', b));

// File names that mention neither the genus, the species epithet nor the common name
const norm = (x) => String(x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]+/g, ' ');
const unclear = species.filter((s) => s.image && !s.image.genusOnly).filter((s) => {
  const f = norm(decodeURIComponent(s.image.file || ''));
  const [genus, epithet] = norm(s.scientific).trim().split(' ');
  const commonWords = norm(s.common).trim().split(' ').filter((w) => w.length > 3 && !['turtle', 'tortoise', 'terrapin'].includes(w));
  return !f.includes(genus) && !(epithet && f.includes(epithet)) && !commonWords.some((w) => f.includes(w));
});
console.log(`\n${unclear.length} photos whose file name doesn't name the species (review by eye):`);
unclear.forEach((s) => console.log(`  ${s.id} · ${s.common} · ${s.image.file}`));
