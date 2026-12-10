// prints how every species falls into the taxonomy, habitat and diet groups
// usage: node scripts/groupings.mjs [habitat|diet] [group]   (second form lists the species)

import { FAMILIES, taxonOf, habitatGroup, dietGroup } from '../public/js/groups.js';
import { loadSpecies } from './lib/paths.mjs';

const all = loadSpecies();
const tally = (keyOf) => all.reduce((m, s) => ((m[keyOf(s)] = (m[keyOf(s)] || 0) + 1), m), {});
const unknownFamilies = [...new Set(all.map((s) => s.family).filter((f) => !FAMILIES[f]))];
console.log('suborder', tally((s) => taxonOf(s).suborder), unknownFamilies.length ? `UNMAPPED FAMILIES: ${unknownFamilies}` : '');
console.log('habitat', tally(habitatGroup));
console.log('diet', tally(dietGroup));

const [kind, group] = process.argv.slice(2);
const keyOf = { habitat: habitatGroup, diet: dietGroup }[kind];
if (keyOf) {
  for (const s of all.filter((x) => !group || keyOf(x) === group)) {
    console.log(keyOf(s).padEnd(10), `aq${s.traits.aquatic}`.padEnd(5), s.id.padEnd(32), s[kind]);
  }
}
