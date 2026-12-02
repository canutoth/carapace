# Species data schema

Every species lives in a JSON file under `data/raw/<group>.json`. Each file is a
JSON **array** of species objects. `node scripts/validate-raw.mjs data/raw/<group>.json`
checks a file; it must print `OK` before the file is considered done.

Scope: **species level only** (no subspecies). Living species follow the Turtle
Taxonomy Working Group checklist (2021) as closely as you know it. Recently extinct
(Holocene) species stay in their family's category with `"extinct": true`.
Fossil species go in the `prehistoric` category. Only include species you are
confident are real, validly named taxa. Never invent a species.

## Fields

| field | type | notes |
|---|---|---|
| `id` | string | kebab-case of the scientific name, e.g. `chelonia-mydas`. Unique. |
| `common` | string | English common name, e.g. `Green Sea Turtle` (Title Case). For fossils with no common name use a descriptive one, e.g. `Archelon` or `Giant Atlas Tortoise`. |
| `scientific` | string | Binomial, e.g. `Chelonia mydas`. |
| `family` | string | e.g. `Cheloniidae`. Stem fossils outside a family: `Testudinata (stem)` or the best higher group. |
| `category` | enum | one of `sea`, `tortoise`, `pond-box`, `asian-river`, `mud-musk`, `snapping`, `softshell`, `side-neck-austral`, `side-neck-afro`, `prehistoric` (see below) |
| `status` | enum | IUCN code: `CR`, `EN`, `VU`, `NT`, `LC`, `DD`, `NE` (not evaluated), `EX` (recently extinct), `FOSSIL` (known only from fossils) |
| `extinct` | bool | true for `EX` and `FOSSIL` |
| `era` | string or null | for extinct species: e.g. `Late Cretaceous, ~80–70 million years ago` or `Extinct c. 1840`. null for living. |
| `region` | enum | primary region: `na` North America incl. Mexico; `sa` Central & South America + Caribbean; `eu` Europe, Mediterranean, Middle East, Central Asia; `af` mainland Africa; `md` Madagascar & Indian Ocean islands (Seychelles, Mascarenes, Aldabra); `as` South, Southeast & East Asia; `au` Australia, New Guinea & Pacific islands; `oc` open oceans worldwide (sea turtles, marine fossils whose range was oceanic) |
| `range` | string | one short phrase of where it lives/lived |
| `habitat` | string | short phrase |
| `size` | string | e.g. `Carapace up to 1.2 m, 70–190 kg` |
| `diet` | string | short phrase |
| `lifespan` | string | short phrase, `Unknown` allowed |
| `description` | string | 2–4 factual sentences about the animal (appearance, behaviour, ecology, why it matters). |
| `funFact` | string | one surprising, true sentence. |
| `wiki` | string | the English Wikipedia article title most likely to exist for it (usually the common-name article; the scientific name otherwise). |
| `tagline` | string | 2–5 word personality archetype, e.g. `The Gentle Navigator`. Make them varied; avoid reusing the same tagline within a file. |
| `personality` | string | 2–3 sentences, **second person** ("You are…"), personality-quiz style, warm and witty, explicitly drawing on this species' real biology/behaviour. |
| `strengths` | string[3] | three short phrases (2–4 words each). |
| `growth` | string | one sentence: a gentle "watch out for…" growth area, tied to the biology. |
| `traits` | object | 14 integer scores 0–10, rubric below. |

### Categories

- `sea` — Cheloniidae, Dermochelyidae
- `tortoise` — Testudinidae
- `pond-box` — Emydidae
- `asian-river` — Geoemydidae (incl. the Neotropical *Rhinoclemmys*)
- `mud-musk` — Kinosternidae, Dermatemydidae
- `snapping` — Chelydridae, Platysternidae
- `softshell` — Trionychidae, Carettochelyidae
- `side-neck-austral` — Chelidae
- `side-neck-afro` — Pelomedusidae, Podocnemididae
- `prehistoric` — all fossil-only species, of any lineage

## Trait rubric (integers 0–10)

These drive the personality quiz, so score the **animal's real biology**
consistently. Use the whole range; don't cluster everything at 5.

| trait | 0 means | 5 means | 10 means |
|---|---|---|---|
| `aquatic` | strictly terrestrial (desert/forest tortoise) | semi-aquatic, box turtle, wanders between land and water | fully aquatic; 10 = pelagic marine |
| `roaming` | tiny home range, sedentary | moderate wanderer | huge ranges / transoceanic migrations |
| `size` | tiny (< 12 cm carapace) | ~25–35 cm | giant (> 1 m) |
| `longevity` | short-lived, matures fast | typical (30–50 y) | extremely long-lived, very slow maturing (100+ y) |
| `boldness` | very shy, withdraws/hides at once | will musk/hiss/bite if handled | aggressive, snaps, bold predator |
| `sociality` | solitary, territorial | tolerates others | gregarious: mass basking piles, mass nesting (arribadas), herds |
| `carnivory` | strict herbivore | omnivore | strict carnivore / predator |
| `nocturnal` | strongly diurnal sun-basker | crepuscular / mixed | nocturnal or deeply secretive (buried, cave, deep water) |
| `adaptability` | micro-endemic specialist, narrow niche | moderate | widespread generalist, tolerates disturbance, invasive |
| `armor` | soft / flexible / reduced shell (softshells, pancake tortoise, leatherback) | ordinary shell | fortress: hinged closing shell or massive dome/spikes |
| `quirk` | the "classic" turtle look/behaviour | some unusual feature | bizarre (matamata, pig-nose, snake-neck, big-headed, horned) |
| `energy` | sluggish sit-and-wait | moderate | very active, fast swimmer/forager |
| `warmth` | cold-tolerant, temperate, hibernates long | warm-temperate / subtropical | fully tropical, heat-loving |
| `ancient` | modern lineage | "living fossil" vibes (e.g. alligator snapper, leatherback ≈ 3–4) | extinct prehistoric (fossils 8–10; Triassic stem turtles = 10). Recently (Holocene) extinct species ≈ 5–6. |

## Example

```json
{
  "id": "chelonia-mydas",
  "common": "Green Sea Turtle",
  "scientific": "Chelonia mydas",
  "family": "Cheloniidae",
  "category": "sea",
  "status": "EN",
  "extinct": false,
  "era": null,
  "region": "oc",
  "range": "Tropical and subtropical oceans worldwide",
  "habitat": "Seagrass meadows, coral reefs, open ocean",
  "size": "Carapace up to 1.2 m, 70–190 kg",
  "diet": "Herbivore as an adult: seagrass and algae",
  "lifespan": "80+ years",
  "description": "One of the largest hard-shelled sea turtles, named for the green fat beneath its shell rather than its carapace. Adults graze seagrass meadows, keeping them healthy like underwater lawnmowers. Females return across entire oceans to nest on the beach where they hatched.",
  "funFact": "Green turtles can stay underwater for up to five hours while resting.",
  "wiki": "Green sea turtle",
  "tagline": "The Gentle Navigator",
  "personality": "You are calm, steady and quietly epic: you'll cross an ocean for the people and places you love and somehow make it look relaxed. Like the green turtle tending its seagrass meadow, you keep your corner of the world healthy without needing applause.",
  "strengths": ["Unshakeable sense of direction", "Patient caretaker", "Calm under pressure"],
  "growth": "You can drift so far on long journeys that others forget to look for you — surface for air and check in.",
  "traits": { "aquatic": 10, "roaming": 10, "size": 9, "longevity": 8, "boldness": 3, "sociality": 6, "carnivory": 1, "nocturnal": 2, "adaptability": 6, "armor": 5, "quirk": 2, "energy": 7, "warmth": 8, "ancient": 2 }
}
```
