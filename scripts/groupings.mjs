// Prints how every species falls into the taxonomy, habitat and diet groups.
// Usage: node scripts/groupings.mjs [habitat|diet] [group]   (second form lists species)
import { readFileSync } from 'node:fs';
import { FAMILIES, taxonOf, habitatGroup, dietGroup } from '../public/js/groups.js';

const all = JSON.parse(readFileSync(new URL('../public/data/species.json', import.meta.url)));
const tally = (f) => all.reduce((m, s) => ((m[f(s)] = (m[f(s)] || 0) + 1), m), {});
const unknownFam = [...new Set(all.map((s) => s.family).filter((f) => !FAMILIES[f]))];
console.log('suborder', tally((s) => taxonOf(s).suborder), unknownFam.length ? `UNMAPPED FAMILIES: ${unknownFam}` : '');
console.log('habitat', tally(habitatGroup));
console.log('diet', tally(dietGroup));
const [kind, group] = process.argv.slice(2);
if (kind === 'habitat' || kind === 'diet') {
  const f = kind === 'habitat' ? habitatGroup : dietGroup;
  for (const s of all.filter((x) => !group || f(x) === group)) {
    console.log(f(s).padEnd(10), `aq${s.traits.aquatic}`.padEnd(5), s.id.padEnd(32), kind === 'habitat' ? s.habitat : s.diet);
  }
}
