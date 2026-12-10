// catalog vocab: regions, shell families (categories) and iucn statuses
// shared by the app, the validators and the build so the lists live in one place

export const REGIONS = {
  na: 'North America', sa: 'Central & South America', eu: 'Europe & Mediterranean', af: 'Africa',
  md: 'Madagascar & Indian Ocean', as: 'Asia', au: 'Australasia', oc: 'Open Ocean',
};

export const CATEGORIES = {
  sea: { name: 'Sea Turtles', blurb: 'Ocean wanderers that cross entire seas and return to the beach where they hatched.' },
  tortoise: { name: 'Tortoises', blurb: 'Land-dwelling, dome-shelled, long-lived — from palm-sized to colossal.' },
  'pond-box': { name: 'Pond, Box & Map Turtles', blurb: 'The basking sliders, painted turtles, map turtles and hinged box turtles of the New World and Europe.' },
  'asian-river': { name: 'River, Leaf & Box Turtles', blurb: 'The Geoemydidae: Asian box turtles, leaf turtles, river terrapins and their Neotropical cousins.' },
  'mud-musk': { name: 'Mud & Musk Turtles', blurb: 'Small, scrappy bottom-walkers famous for their pungent defensive musk.' },
  snapping: { name: 'Snapping & Big-headed Turtles', blurb: 'Ambush predators with formidable jaws, rugged shells and attitude.' },
  softshell: { name: 'Softshells & Pig-nose', blurb: 'Pancake-flat, leathery-shelled speedsters with snorkel noses.' },
  'side-neck-austral': { name: 'Austro-American Side-necks', blurb: 'Chelidae: snake-necks, matamatas and their kin, folding their necks sideways.' },
  'side-neck-afro': { name: 'Afro-American Side-necks', blurb: 'Helmeted, hinged and river side-necks from Africa, Madagascar and the Amazon.' },
  prehistoric: { name: 'Prehistoric Turtles', blurb: 'Every shell has a backstory: stem turtles, sea giants and horned tanks from deep time.' },
};

// cover photo for each family tile on the home page, a well known and clearly photographed member
export const CATEGORY_COVERS = {
  sea: 'chelonia-mydas', tortoise: 'geochelone-elegans', 'pond-box': 'trachemys-scripta', 'asian-river': 'cuora-amboinensis',
  'mud-musk': 'sternotherus-odoratus', snapping: 'macrochelys-temminckii', softshell: 'carettochelys-insculpta',
  'side-neck-austral': 'chelus-fimbriata', 'side-neck-afro': 'podocnemis-expansa', prehistoric: 'archelon-ischyros',
};

export const STATUS = {
  CR: 'Critically Endangered', EN: 'Endangered', VU: 'Vulnerable', NT: 'Near Threatened', LC: 'Least Concern',
  DD: 'Data Deficient', NE: 'Not Evaluated', EX: 'Extinct', FOSSIL: 'Known from fossils',
};

export const THREATENED = ['CR', 'EN', 'VU'];
