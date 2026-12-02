# Species details schema (field-guide depth)

The species pages are meant to be as informative as a good conservation profile
(e.g. conserveturtles.org's sea-turtle pages): a physical description, a stats box,
what it eats, where it lives, how it breeds, what threatens it and its conservation story.

Details live in `data/details/<group>.json`, a JSON **object** keyed by species `id`
(the same ids as `data/raw/<group>.json`). Every id in the raw file must have an entry.
Check with: `node scripts/validate-details.mjs data/details/<group>.json`, which must print OK.

All text must be factual and accurate for that species. Don't pad: if something is
genuinely unknown, say so briefly ("Nesting has never been documented in the wild.").
Write in plain, engaging field-guide English (third person). No markdown inside strings.

| field | type | content |
|---|---|---|
| `appearance` | string, 3–5 sentences | Physical description: carapace shape/length, colours and patterns, head/neck/limbs, sexual dimorphism, hatchlings, how to tell it from look-alikes. |
| `behavior` | string, 3–5 sentences | Daily and seasonal activity, basking/burrowing/hibernation/aestivation, movement and migration, social behaviour, defence, notable feeding behaviour. |
| `reproduction` | string, 2–4 sentences | Courtship, nesting season and site, clutch size and frequency, incubation length, temperature-dependent sex determination (if known), age at maturity. Fossils: what is known or inferred (e.g. egg fossils, nesting inferred from relatives), briefly. |
| `conservation` | string, 3–5 sentences | Living: IUCN status explained, population trend, key protections (CITES appendix, national laws), conservation programmes, what people can do. Recently extinct (EX): when, how and why it disappeared, and what it teaches. Fossils (FOSSIL): discovery story (where, when, by whom if known) and scientific significance. |
| `weight` | string | e.g. `70–190 kg`, `Up to 450 g`, `Unknown (est. ~2 t)` |
| `population` | string | e.g. `~85,000 nesting females`, `Fewer than 100 adults`, `Unknown; locally common`, `Extinct`, `Known from 3 specimens` |
| `clutch` | string | e.g. `100–120 eggs, 3–5 clutches per season`, `1–2 eggs`, `Unknown` |
| `dietItems` | string[2–7] | Short food items, 1–3 words each, e.g. `["Seagrass", "Algae", "Jellyfish"]`. Fossils: inferred diet items. |
| `habitats` | string[2–5] | Short habitat types, 1–4 words each, e.g. `["Seagrass meadows", "Coral reefs", "Open ocean", "Nesting beaches"]`. |
| `threats` | string[0–8] | Living: main threats, 1–5 words each, e.g. `["Fisheries bycatch", "Egg poaching", "Plastic pollution", "Coastal development"]`. EX: causes of extinction. FOSSIL: may be empty `[]` or list what it faced (predators, climate change). |

## Example

```json
{
  "chelonia-mydas": {
    "appearance": "A large, smooth-shelled sea turtle with a heart-shaped carapace that can be olive, brown, grey or black, often with radiating streaks. Its small, rounded head has a single pair of prefrontal scales between the eyes, which separates it from the similar hawksbill. Males are distinguished by long, thick tails that extend well beyond the shell. Hatchlings are dark on top with a white underside.",
    "behavior": "Adults are mostly coastal grazers that spend their days feeding in seagrass beds and their nights resting under ledges or on the bottom. Some populations bask on beaches, as in Hawaii and the Galápagos. They make long migrations of up to thousands of kilometres between foraging grounds and their natal nesting beaches, navigating partly by Earth's magnetic field.",
    "reproduction": "Females nest every 2–4 years, laying 3–5 clutches of about 110–115 eggs per season on tropical beaches at night. Eggs incubate for about 60 days, and sand temperature decides hatchling sex, with warmer nests producing females. Maturity comes late, at roughly 25–35 years.",
    "conservation": "The green turtle declined sharply through centuries of harvest for meat, eggs and calipee. Decades of nesting-beach protection brought such strong recoveries, in places like Florida, Costa Rica's Tortuguero and Hawaii, that in 2025 the IUCN moved it from Endangered to Least Concern globally, though several regional subpopulations remain threatened and it stays on CITES Appendix I. Remaining threats are bycatch, habitat loss and a disease called fibropapillomatosis. Turning off beachfront lights and cutting plastic use helps directly.",
    "weight": "70–190 kg",
    "population": "~85,000 nesting females",
    "clutch": "~110 eggs, 3–5 clutches per season",
    "dietItems": ["Seagrass", "Algae", "Jellyfish (juveniles)", "Sponges (juveniles)"],
    "habitats": ["Seagrass meadows", "Coral reefs", "Open ocean (juveniles)", "Tropical nesting beaches"],
    "threats": ["Fisheries bycatch", "Egg & meat harvest", "Coastal development", "Fibropapillomatosis", "Plastic pollution", "Climate change"]
  }
}
```
