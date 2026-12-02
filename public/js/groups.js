// The field guide's alternative groupings (taxonomy, habitat, diet). Shared by the build
// (scripts/build-data.mjs stamps each species with its group keys) and the browser (which
// needs the names and blurbs). Rules are deterministic; `node scripts/groupings.mjs`
// prints how all species fall into the groups.

/** Family → common name + suborder. Placement follows current consensus; several
 *  Mesozoic families are of debated position and are filed under "stem". */
export const FAMILIES = {
  // Cryptodira: hidden-necked turtles (pull the head straight back)
  Cheloniidae: ['Hard-shelled sea turtles', 'cryptodira'],
  Dermochelyidae: ['Leatherbacks', 'cryptodira'],
  Chelonioidea: ['Early sea turtles (family unassigned)', 'cryptodira'],
  Protostegidae: ['Protostegids, giant Cretaceous sea turtles', 'cryptodira'],
  Toxochelyidae: ['Toxochelyids, early sea turtles', 'cryptodira'],
  Chelydridae: ['Snapping turtles', 'cryptodira'],
  Platysternidae: ['Big-headed turtle', 'cryptodira'],
  Emydidae: ['Pond, box and map turtles', 'cryptodira'],
  Geoemydidae: ['Asian river, leaf and roofed turtles', 'cryptodira'],
  Testudinidae: ['Tortoises', 'cryptodira'],
  Kinosternidae: ['Mud and musk turtles', 'cryptodira'],
  Dermatemydidae: ['Central American river turtle', 'cryptodira'],
  Trionychidae: ['Softshell turtles', 'cryptodira'],
  Carettochelyidae: ['Pig-nosed turtle', 'cryptodira'],
  Adocidae: ['Adocids, Cretaceous river turtles', 'cryptodira'],
  Nanhsiungchelyidae: ['Nanhsiungchelyids, Cretaceous land turtles', 'cryptodira'],
  // Pleurodira: side-necked turtles (fold the neck sideways)
  Chelidae: ['Austro-American side-necked turtles', 'pleurodira'],
  Pelomedusidae: ['African mud and helmeted turtles', 'pleurodira'],
  Podocnemididae: ['South American and Madagascan side-necks', 'pleurodira'],
  Bothremydidae: ['Bothremydids, Cretaceous side-necks', 'pleurodira'],
  Araripemydidae: ['Araripemydids, Cretaceous side-necks', 'pleurodira'],
  Sahonachelyidae: ['Sahonachelyids, Cretaceous side-necks', 'pleurodira'],
  // Stem turtles and early offshoots of uncertain placement
  'Pantestudines (stem)': ['Turtle forerunners', 'stem'],
  'Testudinata (stem)': ['Early shelled turtles', 'stem'],
  Proganochelyidae: ['Proganochelyids, Triassic turtles', 'stem'],
  Proterochersidae: ['Proterochersids, Triassic turtles', 'stem'],
  Australochelyidae: ['Australochelyids, early turtles', 'stem'],
  Xinjiangchelyidae: ['Xinjiangchelyids, Jurassic turtles', 'stem'],
  Sichuanchelyidae: ['Sichuanchelyids, Jurassic turtles', 'stem'],
  Helochelydridae: ['Helochelydrids, spiky Cretaceous turtles', 'stem'],
  Meiolaniidae: ['Meiolaniids, horned turtles', 'stem'],
  Pleurosternidae: ['Pleurosternids, Jurassic–Cretaceous turtles', 'stem'],
  Baenidae: ['Baenids, North American river turtles', 'stem'],
  Sinemydidae: ['Sinemydids, Cretaceous Asian turtles', 'stem'],
  Plesiochelyidae: ['Plesiochelyids, Jurassic coastal turtles', 'stem'],
  Thalassochelydia: ['Thalassochelydians, Jurassic marine turtles', 'stem'],
};

export const SUBORDERS = {
  cryptodira: { name: 'Hidden-necked turtles', sci: 'Cryptodira', blurb: 'Pull the head straight back into the shell. Sea turtles, tortoises, snappers, softshells and most pond turtles.' },
  pleurodira: { name: 'Side-necked turtles', sci: 'Pleurodira', blurb: 'Fold the neck sideways under the shell’s rim. Today found only in the Southern Hemisphere’s fresh waters.' },
  stem: { name: 'Stem turtles and early offshoots', sci: 'stem Testudines', blurb: 'Lineages that branched off before, or close to, the split between the two living groups. Several placements are still debated.' },
};

export const HABITATS = {
  sea: { name: 'Seas and coasts', blurb: 'Open ocean, reefs, seagrass meadows, estuaries and salt marshes.' },
  rivers: { name: 'Rivers and lakes', blurb: 'Flowing water and large permanent lakes, from mountain streams to the Amazon.' },
  wetlands: { name: 'Ponds, swamps and marshes', blurb: 'Still or seasonal shallow water: ponds, bogs, swamps, rice fields and rain pools.' },
  forest: { name: 'Forests', blurb: 'Land turtles of rainforest floors, woodland and leaf litter.' },
  grassland: { name: 'Grasslands and scrub', blurb: 'Savanna, steppe, prairie, thornbush and shrubland.' },
  desert: { name: 'Deserts and dry lands', blurb: 'Deserts, semi-deserts, dunes and arid rocky hills.' },
};

export const DIETS = {
  plants: { name: 'Plant eaters', blurb: 'Grasses, leaves, fruit, cactus and seagrass make up nearly all of the diet.' },
  omnivore: { name: 'Omnivores', blurb: 'A mixed diet of plants and animals, taken as opportunity allows.' },
  predator: { name: 'Predators and scavengers', blurb: 'Mostly animal food: fish, frogs, invertebrates and carrion.' },
  specialist: { name: 'Specialists', blurb: 'Built around one kind of food: jellyfish, sponges, snails, insects or fungi.' },
};

const firstHit = (text, table) => {
  let best = null;
  for (const [key, re] of table) {
    const m = re.exec(text);
    if (m && (!best || m.index < best.index)) best = { key, index: m.index };
  }
  return best;
};

const WATER = [
  ['sea', /\b(seas?|ocean|oceanic|marine|reefs?|seagrass|estuar\w*|salt ?marsh\w*|brackish|mangroves?|tidal|coastal (seas?|waters?)|continental shel\w+|epicontinental)\b/],
  ['rivers', /\b(rivers?|streams?|creeks?|lakes?|rapids|torrents?|brooks?|channels?|backwaters?|oxbows?|reservoirs?|billabongs?|waterholes?|igapó)\b/],
  ['wetlands', /\b(ponds?|lagoons?|swamps?|marsh(es)?|bogs?|fens?|wetlands?|pools?|pans?|ditch(es)?|paddies|rice ?fields?|floodplains?|flooded|bayous?|vleis?|dambos?|sloughs?|puddles?|wallows?|dams?|seeps?|springs?|wells?|ephemeral|temporary)\b/],
];
const LAND = [
  ['forest', /\b(forests?|woodlands?|woods|jungles?|leaf litter|rainforests?|cloud forest|bamboo|thickets?|plantations?)\b/],
  ['grassland', /\b(grass(lands?|y)?|savannas?|savannahs?|steppes?|prairies?|meadows?|scrub(land)?s?|shrub(land)?s?|thorn ?bush|bushland|fynbos|chaco|cerrado|caatinga|heath(land)?s?|fields?|pastures?|farmland|hillsides?|maquis|garrigue)\b/],
  ['desert', /\b(deserts?|semi-deserts?|arid|dunes?|karoo|succulent|dry rocky|rocky outcrops?|kopjes?|xeric|sand ?plains?)\b/],
];

/** Primary habitat: water species are filed by the first water type the habitat text
 *  names, land species by the first land type; the aquatic trait decides which list. */
export function habitatGroup(s) {
  let h = s.habitat.toLowerCase();
  if (s.category === 'sea') return 'sea';
  if (/freshwater/.test(h)) h = h.replace(/brackish|mangroves?/g, ''); // "freshwater and brackish ponds" is not a sea turtle
  const water = firstHit(h, WATER);
  const land = firstHit(h, LAND);
  if (s.traits.aquatic >= 5) return water?.key ?? (s.traits.aquatic >= 9 ? 'rivers' : 'wetlands');
  // semi-aquatic: whichever setting the habitat text names first
  if (water && s.traits.aquatic >= 4 && (!land || water.index < land.index)) return water.key;
  if (land) return land.key;
  if (water && s.traits.aquatic >= 3) return water.key;
  return s.traits.warmth >= 8 && s.traits.adaptability >= 6 ? 'desert' : 'grassland';
}

const DIET_RULES = [
  ['specialist', /^(probably |possibly )?(mostly |mainly |largely )?(jellyfish|sponges|snails|molluscs|crabs|insects( and sponges)?|aquatic insect larvae|soft-bodied|hard-shelled|mushrooms|females (crush|eat)|specialist|small prey sucked)/],
  ['plants', /^(probably |possibly )?(mostly |mainly |largely )?(herbivor\w*|plants?|grasses|grass|leaves|cactus|herbs|fruits?|fallen fruit|low|browse|young leaves|succulents|small succulents|sparse grasses|desert|steppe|dry grasses|prickly|seagrass|omnivore leaning herbivorous)/],
  ['omnivore', /omnivor/],
  ['predator', /^(probably |possibly )?(an? )?(opportunistic |specialist )?(mostly |mainly |largely )?(carniv\w*|fish|prey|large prey|small|bottom-dwelling|invertebrates|insects|worms)/],
];

/** Diet group from the lead phrase of the diet text; vague or unknown diets
 *  ("Uncertain", "Unknown") fall back to the 0–10 carnivory trait. */
export function dietGroup(s) {
  const d = s.diet.toLowerCase().split(/[:;(]/)[0].trim();
  for (const [key, re] of DIET_RULES) if (re.test(d)) return key;
  const c = s.traits.carnivory;
  return c >= 7 ? 'predator' : c <= 3 ? 'plants' : 'omnivore';
}

export function taxonOf(s) {
  const fam = FAMILIES[s.family];
  return { suborder: fam ? fam[1] : 'stem', familyName: fam ? fam[0] : s.family, genus: s.scientific.split(' ')[0] };
}
