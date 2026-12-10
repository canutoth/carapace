// emoji for diet items and habitats on the species page

// diet: the FIRST matching rule wins, so specific words come before generic ones
// ("jellyfish" before "fish", "grasshopper" before "grass", "seedling" before "seed")
const FOOD_ICONS = [
  [/grasshopper|cricket|locust/, '🦗'],
  [/jelly|cnidarian|sea pen|comb jell|salp|pyrosome|siphonophore|tunicate/, '🪼'], [/anemone|coral|zoanthid/, '🪸'],
  [/shrimp|prawn/, '🦐'], [/crayfish|yabb|lobster/, '🦞'], [/crab|crustac|barnacle|isopod|amphipod/, '🦀'],
  [/squid|cephalopod|ammonite|octop/, '🦑'], [/snail|slug|whelk|conch|periwinkle/, '🐌'],
  [/mollus|clam|mussel|bivalve|oyster|shellfish|shelled/, '🐚'], [/sponge/, '🧽'], [/frog|toad|tadpole|amphibian/, '🐸'],
  [/fish/, '🐟'], [/worm|leech/, '🪱'], [/insect|beetle|larva|grub|nymph|bug|termite|\bants?\b|caterpillar|millipede|spider/, '🪲'],
  [/turtle/, '🐢'], [/crocodyl|crocodil|caiman|alligator/, '🐊'], [/carrion|carcass|dead|bone/, '🦴'],
  [/fruit|berr|\bfigs?\b|guava/, '🍎'], [/fung|mushroom/, '🍄'], [/flower|blossom/, '🌸'],
  [/cactus|cact|succulent|prickly pear|opuntia/, '🌵'], [/seedling/, '🌱'], [/seed|\bnuts?\b/, '🌰'], [/bird/, '🐦'], [/\beggs?\b/, '🥚'],
  [/snake|reptile|lizard/, '🦎'], [/mammal|rodent/, '🐭'],
  [/seagrass|alga|weed|plant|leaf|leaves|grass|herb|vegetation|shoot|shrub|browse|moss|lichen|sedge|fern|clover|forb|legume|annual|hyacinth/, '🌿']];

export function foodIcon(text) {
  const t = text.toLowerCase();
  return FOOD_ICONS.find(([re]) => re.test(t))?.[1] ?? '🍽️';
}

// habitat: special phrases first (where the last word would mislead), then whichever rule
// matches the LAST habitat word wins, since in english the main noun comes last:
// "forest ponds" -> pond, "desert rivers" -> river, "coastal scrub" -> scrub
const HAB_SPECIAL = [
  [/alligator nest/, '🐊'], [/coral-rag/, '🌾'], [/carolina bays/, '🪷'], [/seagrass|mangrove/, '🌊'],
  [/coastal (seas?|waters?)|offshore|feeding waters|open ocean|continental shel|seaway|sea floor|nearshore/, '🌊'],
  [/flooded forest|swamp forest|peat-swamp|swamp channel/, '🪷'], [/forest floor|leaf litter/, '🌳'],
  [/flowing water/, '🏞️'], [/lava field|caldera/, '🌋'], [/swampy|flooded (fields?|grasslands?|savannas?)|seasonally flooded/, '🪷']];
const HAB_ICONS = [
  [/reefs?|coral/, '🪸'], [/ocean|\bseas?\b|marine|pelagic|\bcoasts?\b|estuar\w*|\bbays?\b/, '🌊'],
  [/beach\w*|sandbanks?|sandbars?|dunes?|shorelines?|sandy nesting \w+/, '🏖️'],
  [/rivers?|riverbanks?|riverbeds?|streams?|creeks?|rapids|riffles?|headwaters|channels?|flowing|brooks?|torrents?/, '🏞️'],
  [/swamps?|marsh\w*|bogs?|wetlands?|\bfens?\b|bayous?|floodplains?|flooded|reedbeds?/, '🪷'],
  [/ponds?|lakes?|lagoons?|pools?|billabongs?|reservoirs?|oxbows?|waters?|waterholes?|canals?|ditch\w*|tanks?|\bdams?\b|\bpans?\b|claypans?|vleis?|dambos?|wallows?|\bwells?\b|springs?|seep\w*|sloughs?|ciénagas?|backwaters?|shallows|shoals?|puddles?|oases/, '💧'],
  [/desert\w*|arid|karoo|sahara|kalahari/, '🏜️'],
  [/savannas?|grass\w*|prairies?|steppe|meadows?|scrub\w*|shrub\w*|thorn\w*|bush\w*|fynbos|renosterveld|thickets?|brushland|pastures?|fields?|plains?|\brice\b|padd(y|ies)|sandhills?|heath/, '🌾'],
  [/\blogs?\b|logjams?|log jams|snags?|fallen trees|deadwood|woody debris/, '🪵'],
  [/forests?|woods?|woodlands?|jungle|rainforest|hammocks?|\bpine\b|bamboo|parks?|coppice|gallery/, '🌳'],
  [/volcan\w*/, '🌋'],
  [/mountains?|rock\w*|crevices?|cliffs?|hill\w*|kopjes?|koppies?|ridges?|outcrops?|gorges?|canyons?|escarpments?|ledges?|slopes?|arroyos?|bajadas?/, '⛰️'],
  [/islands?|atolls?/, '🏝️'], [/burrows?|caves?|\bdens?\b/, '🕳️']]
  .map(([re, icon]) => [new RegExp(re.source, 'g'), icon]); // global once, so matchAll finds every hit

export function habIcon(text) {
  const t = text.toLowerCase().replace(/\(.*?\)/g, ''); // ignore notes like "(nesting)"
  const special = HAB_SPECIAL.find(([re]) => re.test(t));
  if (special) return special[1];
  let best = '📍', bestEnd = -1;
  for (const [re, icon] of HAB_ICONS) {
    for (const m of t.matchAll(re)) {
      const end = m.index + m[0].length;
      if (end > bestEnd) { bestEnd = end; best = icon; }
    }
  }
  return best;
}
