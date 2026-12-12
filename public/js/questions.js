// the 67 questions. each option has an icon, a label and
//   t = trait targets (0-10), r = region votes, k = category votes, w = weight (default 1)
// traits: aquatic roaming size longevity boldness sociality carnivory nocturnal
//         adaptability armor quirk energy warmth ancient
// the targets below are hand written, tuning.js (fitted on persona runs) can refine them

import { OPTION_TUNING } from './tuning.js';

export const CHAPTERS = [
  { id: 'hatch', title: 'Hatchling Days', subtitle: 'Where every turtle story begins: on a dark beach, deciding who to be.' },
  { id: 'waters', title: 'Home Waters', subtitle: 'Sea, river, swamp or desert: where do you feel at home?' },
  { id: 'shell', title: 'Shell & Self', subtitle: 'How do you protect yourself, and how much do you let people see?' },
  { id: 'paddle', title: 'The Daily Paddle', subtitle: 'Food, pace and routine: what a normal day looks like for you.' },
  { id: 'pod', title: 'Pod & Solitude', subtitle: 'Do you prefer company or time alone?' },
  { id: 'migration', title: 'The Long Migration', subtitle: 'Change, travel, size and the long term.' },
  { id: 'deep', title: 'Deep Time', subtitle: 'The weird, the ancient and the unusual.' },
];

export const QUESTION_COUNT = 67;

const Q = (chapter, text, options) => ({ chapter, text, options });
const O = (icon, label, t = {}, extra = {}) => ({ icon, label, t, ...extra });

// hand written version, the persona fit always starts from this one
export const BASE_QUESTIONS = [
  // hatchling days (10)
  Q('hatch', 'You’ve just hatched. The beach is dark and the sea is roaring. What do you do first?', [
    O('🌊', 'Run straight for the waves', { aquatic: 9, energy: 9, roaming: 8 }),
    O('🕳️', 'Dig back into the sand until it feels safer', { nocturnal: 8, boldness: 1, energy: 2 }),
    O('🦀', 'Bite the nearest crab before it bites me', { boldness: 10, carnivory: 8 }),
    O('🏜️', 'Turn around and explore the dunes inland', { aquatic: 1, roaming: 6, adaptability: 6 }),
  ]),
  Q('hatch', 'Your friends would describe your pace through life as…', [
    O('🐢', 'Very slow, but I always get there', { energy: 1, longevity: 9 }),
    O('🚶', 'Steady and calm', { energy: 4, longevity: 7 }),
    O('🏃', 'Quick: I get things done', { energy: 7, longevity: 4 }),
    O('💨', 'Super fast: always rushing somewhere', { energy: 10, longevity: 2 }),
  ]),
  Q('hatch', 'Someone pokes you unexpectedly. Your reflex?', [
    O('🛡️', 'Retreat completely into my shell', { boldness: 0, armor: 9 }),
    O('🪨', 'Freeze and pretend to be a rock', { boldness: 2, nocturnal: 6, energy: 1 }),
    O('🤢', 'Hiss and let out a bad smell, like a musk turtle', { boldness: 6, quirk: 6 }, { k: { 'mud-musk': 1 } }),
    O('⚡', 'Bite back right away', { boldness: 10, armor: 3 }),
  ]),
  Q('hatch', 'At a party, where are you?', [
    O('☀️', 'In the middle of the crowd, enjoying everyone’s company', { sociality: 10, nocturnal: 1 }),
    O('💬', 'Deep in conversation with one or two old friends', { sociality: 5 }),
    O('🍤', 'Next to the snacks, eating', { carnivory: 6, energy: 2, sociality: 4 }),
    O('🛌', 'I stayed home under a blanket', { sociality: 0, nocturnal: 8 }),
  ]),
  Q('hatch', 'How old do you feel inside?', [
    O('🐣', 'Younger than I actually am', { longevity: 2, ancient: 0, energy: 8 }),
    O('🙂', 'About my age', { longevity: 5, ancient: 2 }),
    O('🕯️', 'Older than I am: people call me an old soul', { longevity: 8, ancient: 6 }),
    O('🦕', 'Ancient, as if I’d been around since the dinosaurs', { longevity: 10, ancient: 10 }),
  ]),
  Q('hatch', 'Your favourite time of day?', [
    O('🌅', 'Sunrise, slowly warming up', { nocturnal: 1, warmth: 6 }),
    O('🌞', 'Midday, when the sun is strongest', { nocturnal: 0, warmth: 10 }),
    O('🌆', 'Evening, as the sun goes down', { nocturnal: 6 }),
    O('🌙', 'The middle of the night', { nocturnal: 10 }),
  ]),
  Q('hatch', 'Pick a superpower.', [
    O('🫧', 'Breathe underwater forever', { aquatic: 10, quirk: 5 }),
    O('🏰', 'Become impossible to hurt', { armor: 10, boldness: 3 }),
    O('⏳', 'Live for 300 years', { longevity: 10, energy: 2 }),
    O('👻', 'Turn invisible whenever I want', { nocturnal: 9, boldness: 1 }),
  ]),
  Q('hatch', 'You’re dropped somewhere new with only a map. You…', [
    O('🧭', 'Trust my sense of direction: I always find my way home', { roaming: 9, adaptability: 5 }),
    O('📍', 'Find a comfortable spot nearby and stay there', { roaming: 1, adaptability: 3 }),
    O('🍽️', 'Head wherever the food is', { adaptability: 9, roaming: 6, carnivory: 5 }),
    O('🎩', 'Make a paper hat out of it and wander off anyway', { quirk: 9, energy: 6 }),
  ]),
  Q('hatch', 'Describe your bedroom.', [
    O('🧱', 'Very tidy, with everything put away safely', { armor: 8, adaptability: 3 }),
    O('🧺', 'A comfortable mess: I know where everything is', { adaptability: 7 }),
    O('🟫', 'Dark, damp and messy, like a muddy pond', { aquatic: 6, nocturnal: 6, quirk: 4 }),
    O('🪴', 'Full of plants', { carnivory: 0, warmth: 7 }),
  ]),
  Q('hatch', 'Pick a snack.', [
    O('🥬', 'Fresh greens and flowers', { carnivory: 0 }),
    O('🥭', 'Ripe fruit that’s fallen from a tree', { carnivory: 2, warmth: 9 }),
    O('🪱', 'Worms and bugs', { carnivory: 8 }),
    O('🐌', 'Snails and shellfish: the crunchier the better', { carnivory: 9, quirk: 4 }),
  ]),

  // home waters (10)
  Q('waters', 'Where would you build your dream home?', [
    O('🏝️', 'On a remote tropical beach', { aquatic: 9, warmth: 9 }),
    O('🏞️', 'Beside a lazy, winding river', { aquatic: 7, warmth: 5 }),
    O('🌲', 'In a quiet forest clearing', { aquatic: 3, nocturnal: 5 }),
    O('🏜️', 'In the desert, surrounded by sand and silence', { aquatic: 0, warmth: 9, sociality: 2 }),
  ]),
  Q('waters', 'How do you feel about water?', [
    O('🐟', 'I need it: I’d live in water if I could', { aquatic: 10 }),
    O('🏊', 'Love a long swim, then dry off in the sun', { aquatic: 7, nocturnal: 1 }),
    O('💧', 'A little is enough', { aquatic: 4 }),
    O('🚫', 'I prefer to stay dry', { aquatic: 0 }),
  ]),
  Q('waters', 'Your ideal weather?', [
    O('⛈️', 'Very hot and humid, with afternoon storms', { warmth: 10 }),
    O('🫒', 'A long, dry Mediterranean summer', { warmth: 7, aquatic: 2 }, { r: { eu: 1 } }),
    O('🍂', 'Four clear seasons, including a cold winter', { warmth: 2 }),
    O('🤷', 'I don’t mind: I adapt to anything', { adaptability: 9, warmth: 5 }),
  ]),
  Q('waters', 'Choose a place for a long trip on your own.', [
    O('🏔️', 'Misty mountain streams and rice terraces in Asia', { aquatic: 6 }, { r: { as: 1 } }),
    O('🦒', 'The African savanna at sunset', { aquatic: 2, warmth: 8 }, { r: { af: 1 } }),
    O('🦘', 'The red desert and waterholes of the Australian outback', { warmth: 8 }, { r: { au: 1 } }),
    O('🌳', 'The flooded rainforests of the Amazon', { aquatic: 8, warmth: 10 }, { r: { sa: 1 } }),
  ]),
  Q('waters', 'And where would you go next?', [
    O('🏛️', 'Olive groves and ancient ruins around the Mediterranean', { aquatic: 2 }, { r: { eu: 1 } }),
    O('🐊', 'The swamps and clear rivers of the southern United States', { aquatic: 7 }, { r: { na: 1 } }),
    O('🐒', 'Madagascar, the island of baobab trees and lemurs', { warmth: 9, quirk: 5 }, { r: { md: 1 } }),
    O('🌐', 'The open ocean, with no land in sight', { aquatic: 10, roaming: 10 }, { r: { oc: 1 } }),
  ]),
  Q('waters', 'You can only eat one cuisine for a month. Which?', [
    O('🍜', 'Asian: noodles, dumplings and curries', {}, { r: { as: 1 } }),
    O('🌮', 'North American: tacos and barbecue', {}, { r: { na: 1 } }),
    O('🫓', 'Latin American: arepas, ceviche and feijoada', {}, { r: { sa: 1 } }),
    O('🥘', 'Mediterranean: paella, mezze and fresh bread', {}, { r: { eu: 1 } }),
    O('🍲', 'African: jollof rice, injera and bunny chow', {}, { r: { af: 1 } }),
  ]),
  Q('waters', 'Which animal would you most like as a neighbour?', [
    O('🐨', 'A koala or a platypus', {}, { r: { au: 1 } }),
    O('🐼', 'A giant panda', { warmth: 4 }, { r: { as: 1 } }),
    O('🦎', 'A chameleon', { warmth: 9, quirk: 6 }, { r: { md: 1 } }),
    O('🐬', 'A dolphin', { aquatic: 10, sociality: 7 }, { r: { oc: 1 } }),
    O('🦫', 'A beaver', { aquatic: 6, warmth: 3 }, { r: { na: 1 } }),
  ]),
  Q('waters', 'If you had to pick one kind of water to live in:', [
    O('🌊', 'The sea: the deeper the better', { aquatic: 10, roaming: 8 }, { r: { oc: 1 } }),
    O('🪨', 'A fast, clear river tumbling over rocks', { aquatic: 8, energy: 8 }),
    O('🪷', 'A still, warm, weedy pond', { aquatic: 7, energy: 3, nocturnal: 4 }),
    O('⏱️', 'A pond that dries up every summer, so I have to adapt', { aquatic: 5, adaptability: 9 }),
  ]),
  Q('waters', 'Winter arrives. You…', [
    O('😴', 'Burrow down and sleep for months', { warmth: 1, nocturnal: 6 }),
    O('🧣', 'Put on warm clothes and carry on', { warmth: 3, adaptability: 7 }),
    O('✈️', 'Migrate somewhere warmer', { roaming: 9, warmth: 8 }),
    O('☀️', 'Live somewhere warm all year, so winter never comes', { warmth: 10 }),
  ]),
  Q('waters', 'How big is your personal territory?', [
    O('📍', 'One favourite spot is all I need', { roaming: 0 }),
    O('🏘️', 'The neighbourhood', { roaming: 4 }),
    O('🗺️', 'The whole region', { roaming: 7 }),
    O('🌍', 'The entire planet', { roaming: 10 }),
  ]),

  // shell & self (9)
  Q('shell', 'How easily do you open up to new people?', [
    O('📖', 'Wide open: nothing to hide', { armor: 1, sociality: 8 }),
    O('🔑', 'Gradually, once trust is earned', { armor: 6 }),
    O('🚪', 'I close up completely, like a box turtle shutting its shell', { armor: 10, boldness: 1 }, { k: { 'pond-box': 0.5, 'asian-river': 0.5 } }),
    O('🦷', 'I don’t, and I snap at anyone who gets too close', { boldness: 10, sociality: 1 }),
  ]),
  Q('shell', 'Your approach to conflict?', [
    O('🫥', 'Avoid it and slip away quietly', { boldness: 1, nocturnal: 6 }),
    O('🗿', 'Stand my ground, solid as a rock', { armor: 9, boldness: 5 }),
    O('🎯', 'Attack first', { boldness: 10, carnivory: 8 }),
    O('🤹', 'Do something so strange that everyone forgets the argument', { quirk: 9 }),
  ]),
  Q('shell', 'Your personal style is…', [
    O('👔', 'Classic and timeless', { quirk: 0 }),
    O('🎨', 'Bold patterns and bright colours', { quirk: 5, warmth: 8, nocturnal: 1 }),
    O('🦔', 'Spiky and dramatic', { quirk: 8, armor: 8 }),
    O('🍃', 'Plain colours that help me blend in', { quirk: 3, nocturnal: 7, energy: 2 }),
  ]),
  Q('shell', 'When someone criticises you…', [
    O('☂️', 'It doesn’t bother me at all', { armor: 10 }),
    O('🩹', 'It hurts a little, but I get over it quickly', { armor: 5, adaptability: 7 }),
    O('💔', 'It hurts a lot: I’m sensitive', { armor: 1 }),
    O('↩️', 'I argue back right away', { boldness: 9 }),
  ]),
  Q('shell', 'When you’re stressed, you…', [
    O('🪨', 'Hide under something and wait it out', { boldness: 1, nocturnal: 8 }),
    O('🚶', 'Go for a very long walk or swim', { roaming: 7, energy: 7 }),
    O('🍕', 'Eat a lot', { size: 7, carnivory: 5 }),
    O('😠', 'Get grumpy and snap at everyone', { boldness: 9 }),
  ]),
  Q('shell', 'Pick a piece of protective gear.', [
    O('⛑️', 'A sturdy helmet', { armor: 8, quirk: 2 }),
    O('🏯', 'A fortress with a drawbridge', { armor: 10, sociality: 3 }),
    O('🧥', 'A cloak of invisibility', { nocturnal: 9, armor: 2 }),
    O('👟', 'Really good running shoes', { energy: 10, armor: 1 }),
  ]),
  Q('shell', 'How do you feel about your size?', [
    O('🐘', 'The bigger the better: I like to take up space', { size: 10, boldness: 7 }),
    O('📏', 'Medium is perfect', { size: 5 }),
    O('🐭', 'Small and nimble', { size: 1, energy: 7 }),
    O('🥞', 'Flat, so I can squeeze into tight spaces', { size: 2, armor: 0, quirk: 8 }),
  ]),
  Q('shell', 'Your secrets are…', [
    O('🥚', 'Buried deep, like eggs in the sand', { nocturnal: 7, armor: 7 }),
    O('🤝', 'Shared with my inner circle', { sociality: 6 }),
    O('📢', 'I don’t keep any: I tell people everything', { armor: 1, sociality: 8 }),
    O('🔒', 'Hidden so well that nobody will ever find them', { ancient: 9, quirk: 5 }),
  ]),
  Q('shell', 'Someone steals your sunny spot. You…', [
    O('💪', 'Shove them off the log', { boldness: 8, sociality: 5, nocturnal: 1 }),
    O('🫶', 'Scoot over and share', { sociality: 10, boldness: 2 }),
    O('🔎', 'Leave and find a better spot', { adaptability: 8, roaming: 6 }),
    O('🫧', 'Slip underwater and wait for a chance to get it back', { nocturnal: 7, aquatic: 8, boldness: 4 }),
  ]),

  // the daily paddle (10)
  Q('paddle', 'Your ideal breakfast?', [
    O('🥗', 'A big salad', { carnivory: 0 }),
    O('🍄', 'A fruit bowl with a side of mushrooms', { carnivory: 2, warmth: 8 }),
    O('🍳', 'A bit of everything', { carnivory: 5, adaptability: 8 }),
    O('🐟', 'Fresh fish', { carnivory: 9, aquatic: 9 }),
  ]),
  Q('paddle', 'How do you get what you want?', [
    O('🌱', 'Little by little, a bit every day', { carnivory: 0, energy: 3, sociality: 6 }),
    O('🧺', 'Try lots of things and see what works', { roaming: 6, adaptability: 7 }),
    O('🎣', 'Wait patiently until it comes to me', { energy: 0, carnivory: 9, quirk: 8 }),
    O('🏹', 'Chase it until I get it', { energy: 9, carnivory: 9 }),
  ]),
  Q('paddle', 'The perfect weekend?', [
    O('🏖️', 'Sunbathing, all day long', { nocturnal: 0, warmth: 9, energy: 2 }),
    O('🥾', 'A long hike across open country', { roaming: 8, aquatic: 2, energy: 6 }),
    O('🤿', 'Diving and snorkelling', { aquatic: 10, energy: 7 }),
    O('📺', 'Staying in with the curtains closed, watching series all weekend', { nocturnal: 9, energy: 1 }),
  ]),
  Q('paddle', 'Your productivity style?', [
    O('🐌', 'Slow and steady, one thing at a time', { energy: 2, longevity: 8 }),
    O('🔋', 'Short bursts of hard work, then long naps', { energy: 6, nocturnal: 5 }),
    O('🌪️', 'Always on the move', { energy: 10 }),
    O('🦉', 'I do my best work at night', { nocturnal: 10 }),
  ]),
  Q('paddle', 'How far ahead do you plan?', [
    O('🗓️', 'Decades', { longevity: 10 }),
    O('📆', 'A few years', { longevity: 7 }),
    O('📝', 'Next week, maybe', { longevity: 4 }),
    O('🎢', 'I live entirely in the moment', { longevity: 1, energy: 8 }),
  ]),
  Q('paddle', 'Choose a hobby.', [
    O('🌻', 'Gardening', { carnivory: 0, aquatic: 2 }),
    O('🎣', 'Fishing', { carnivory: 8, aquatic: 7, energy: 2 }),
    O('🧳', 'Long-distance travel', { roaming: 10 }),
    O('🏺', 'Collecting fossils and strange antiques', { ancient: 9, quirk: 7 }),
  ]),
  Q('paddle', 'How spicy do you like your food?', [
    O('🥛', 'Mild, please', { boldness: 2, warmth: 3 }),
    O('🌶️', 'Medium', { boldness: 5, warmth: 6 }),
    O('🔥', 'As spicy as possible', { boldness: 8, warmth: 9 }),
    O('🦪', 'I don’t care about spice, I just want crunchy shellfish', { carnivory: 9, quirk: 6 }),
  ]),
  Q('paddle', 'Your relationship with routine?', [
    O('⏰', 'Same spot, same time, every single day', { roaming: 0, adaptability: 2 }),
    O('〰️', 'A routine, but a flexible one', { adaptability: 6 }),
    O('🎲', 'Different every day', { adaptability: 9, roaming: 7 }),
    O('🍂', 'My routine changes with the seasons', { roaming: 9, longevity: 7 }),
  ]),
  Q('paddle', 'Pick a vehicle.', [
    O('🪖', 'A tank', { armor: 10, energy: 2, size: 8 }),
    O('🚤', 'A speedboat', { aquatic: 9, energy: 10 }),
    O('🛟', 'A submarine', { aquatic: 10, nocturnal: 8 }),
    O('🚲', 'A bicycle', { energy: 6, size: 3, adaptability: 7 }),
  ]),
  Q('paddle', 'Your sleep schedule?', [
    O('🐓', 'Early to bed, early to rise', { nocturnal: 0 }),
    O('🛏️', 'Normal hours', { nocturnal: 3 }),
    O('🌃', 'Night owl, through and through', { nocturnal: 8 }),
    O('🧊', 'I could sleep through the whole winter', { warmth: 1, longevity: 8 }),
  ]),

  // pod & solitude (9)
  Q('pod', 'Group projects are…', [
    O('🎉', 'Great: the more people, the better', { sociality: 10 }),
    O('👍', 'Fine, with the right people', { sociality: 6 }),
    O('📨', 'I do my part alone and send it in', { sociality: 2 }),
    O('👑', 'I take charge of the group', { boldness: 8, size: 8 }),
  ]),
  Q('pod', 'How many close friends do you have?', [
    O('🏟️', 'Lots: I’m always with a big group', { sociality: 10 }),
    O('🖐️', 'A few good friends', { sociality: 6 }),
    O('✌️', 'One or two', { sociality: 3 }),
    O('🧍', 'None: I like being on my own', { sociality: 0 }),
  ]),
  Q('pod', 'How do you show people you care?', [
    O('🌤️', 'Spending time together, relaxing side by side', { sociality: 8, nocturnal: 1 }),
    O('🎁', 'Giving gifts, usually food', { sociality: 5, carnivory: 4 }),
    O('🛡️', 'Protecting them and helping with things', { boldness: 7, armor: 6 }),
    O('🌌', 'Giving them plenty of space, and expecting the same', { sociality: 0 }),
  ]),
  Q('pod', 'First week at a new school or job, you…', [
    O('🙌', 'Befriend everyone', { sociality: 9, adaptability: 8 }),
    O('🤝', 'Find one buddy and stick together', { sociality: 5 }),
    O('👀', 'Observe quietly from the edges', { sociality: 2, boldness: 2 }),
    O('🦖', 'Show everyone that I’m the boss', { boldness: 10 }),
  ]),
  Q('pod', 'Your neighbours are…', [
    O('🏡', 'Practically family: we share everything', { sociality: 9 }),
    O('👋', 'People I wave at', { sociality: 5 }),
    O('❔', 'I don’t know who they are', { sociality: 1, nocturnal: 6 }),
    O('🍖', 'Rivals: I don’t let them near my food', { carnivory: 10, boldness: 9 }),
  ]),
  Q('pod', 'In your family you’re the…', [
    O('🛡️', 'Protector', { armor: 8, boldness: 7 }),
    O('🕊️', 'Peacekeeper', { boldness: 2, sociality: 7 }),
    O('🧳', 'One who travels a lot and visits on holidays', { roaming: 9 }),
    O('🌀', 'Weird one (in a good way)', { quirk: 9 }),
  ]),
  Q('pod', 'Big crowds make you feel…', [
    O('⚡', 'Energised', { sociality: 10, energy: 8 }),
    O('🙂', 'Fine, for a while', { sociality: 5 }),
    O('🥱', 'Drained', { sociality: 2, energy: 3 }),
    O('😤', 'Irritated and snappy', { sociality: 0, boldness: 9 }),
  ]),
  Q('pod', 'A friend is in crisis. You…', [
    O('🚀', 'Show up immediately, however far away', { roaming: 9, energy: 8 }),
    O('🍲', 'Bring food', { sociality: 7, carnivory: 3 }),
    O('🪑', 'Sit with them in silence for hours', { energy: 1, longevity: 8 }),
    O('😠', 'Go and confront whoever upset them', { boldness: 10 }),
  ]),
  Q('pod', 'Your texting style?', [
    O('⚡', 'Instant replies', { energy: 9, sociality: 8 }),
    O('📬', 'Within a day', { energy: 5 }),
    O('🐢', 'Very slow replies, sometimes weeks later', { energy: 0, longevity: 9 }),
    O('🌚', 'Strange memes in the middle of the night', { nocturnal: 9, quirk: 8 }),
  ]),

  // the long migration (9)
  Q('migration', 'Your relationship with change?', [
    O('🔥', 'I love it: I do well anywhere', { adaptability: 10 }),
    O('🌱', 'I adapt, eventually', { adaptability: 6 }),
    O('📌', 'I like things exactly as they are', { adaptability: 2 }),
    O('🏺', 'I’ve seen so much change that nothing surprises me', { longevity: 10, ancient: 7 }),
  ]),
  Q('migration', 'Pick a travel style.', [
    O('🎒', 'Backpacking across continents', { roaming: 9, adaptability: 8 }),
    O('🔁', 'Back to the same beloved spot every year', { roaming: 7, adaptability: 3 }),
    O('🏠', 'I’d rather stay home', { roaming: 1 }),
    O('🛶', 'Crossing an ocean on a raft', { roaming: 10, aquatic: 10 }),
  ]),
  Q('migration', 'You move to a new country tomorrow. You…', [
    O('🏡', 'Settle in fast and feel at home right away', { adaptability: 10, boldness: 6 }),
    O('👥', 'Find my people', { sociality: 7, adaptability: 6 }),
    O('🥺', 'Miss home for a very long time', { adaptability: 1 }),
    O('🚶', 'Start walking back home', { roaming: 9, adaptability: 3 }),
  ]),
  Q('migration', 'At your 150th birthday party, what will people say?', [
    O('🗿', '“You haven’t changed a bit.”', { longevity: 10, ancient: 6 }),
    O('🗺️', '“Is there anywhere you haven’t been?”', { roaming: 10 }),
    O('😱', '“You’re still as fierce as ever.”', { boldness: 10, size: 8 }),
    O('💐', '“You’re the gentlest soul we know.”', { boldness: 0, carnivory: 1 }),
  ]),
  Q('migration', 'Your physical presence is…', [
    O('🏔️', 'Towering: impossible to miss', { size: 10 }),
    O('🧱', 'Solid and sturdy', { size: 7, armor: 7 }),
    O('📦', 'Compact', { size: 3 }),
    O('🤏', 'Pocket-sized', { size: 0 }),
  ]),
  Q('migration', 'How do you get through a hard time when there’s very little to go around?', [
    O('⏸️', 'Hide away and wait until things get better', { adaptability: 8, longevity: 7, warmth: 8 }),
    O('🐫', 'Use what I have very carefully: I always keep some saved', { aquatic: 0, warmth: 10 }),
    O('➡️', 'Move somewhere better', { roaming: 8, adaptability: 6 }),
    O('😵', 'Panic', { adaptability: 1, energy: 8 }),
  ]),
  Q('migration', 'Your career path?', [
    O('🏛️', 'The same job for fifty years', { longevity: 9, roaming: 1 }),
    O('🪜', 'A steady climb', { longevity: 6 }),
    O('🔀', 'Many jobs in many places', { roaming: 8, adaptability: 9 }),
    O('🦈', 'I grab every opportunity I see', { carnivory: 7, adaptability: 8, boldness: 6 }),
  ]),
  Q('migration', 'What does “home” mean to you?', [
    O('🎒', 'Wherever I happen to be', { roaming: 9, adaptability: 8 }),
    O('🧲', 'The place I always return to, no matter how far I go', { roaming: 8, longevity: 7 }),
    O('🔒', 'A place I never leave', { roaming: 0 }),
    O('🫂', 'A home I share with anyone who needs a place to stay', { sociality: 7, aquatic: 0, nocturnal: 6 }),
  ]),
  Q('migration', 'What will your legacy be?', [
    O('👨‍👩‍👧‍👦', 'Generations of descendants', { longevity: 8, sociality: 7 }),
    O('🌳', 'Nature that I helped protect', { carnivory: 1, armor: 6 }),
    O('📜', 'Legendary stories of my adventures', { roaming: 9 }),
    O('🦴', 'Fossils that scientists study millions of years from now', { ancient: 10 }),
  ]),

  // deep time (10)
  Q('deep', 'Honestly: how weird are you?', [
    O('😐', 'Not at all: I’m very normal', { quirk: 0 }),
    O('🙃', 'Slightly unusual', { quirk: 4 }),
    O('🦄', 'Quite odd, and I like it', { quirk: 7 }),
    O('👽', 'Extremely weird, and proud of it', { quirk: 10 }),
  ]),
  Q('deep', 'You can live in any era. Which?', [
    O('🌋', 'The Triassic, when the first turtles appeared', { ancient: 10, quirk: 7 }, { k: { prehistoric: 1 } }),
    O('🦖', 'The Cretaceous, when the seas were full of giant reptiles', { ancient: 9, aquatic: 9, size: 9 }, { k: { prehistoric: 1 } }),
    O('🦣', 'The Ice Age', { ancient: 7, warmth: 2, size: 8 }),
    O('📱', 'Today', { ancient: 0 }),
  ]),
  Q('deep', 'If you were a turtle, how would you protect your head?', [
    O('↩️', 'Pull it straight back into my shell', { quirk: 1 }),
    O('↪️', 'Fold my neck sideways under the edge of my shell', { quirk: 6 }, { k: { 'side-neck-afro': 1, 'side-neck-austral': 1 } }),
    O('🐍', 'Grow a neck longer than my shell', { quirk: 9, carnivory: 8 }, { k: { 'side-neck-austral': 1 } }),
    O('🤕', 'I couldn’t hide it, so I’d use it to headbutt', { boldness: 9, armor: 3 }, { k: { sea: 1, snapping: 1 } }),
  ]),
  Q('deep', 'Pick a mythical creature.', [
    O('🐉', 'A dragon', { boldness: 9, size: 9, ancient: 7 }),
    O('🦑', 'The kraken, a giant sea monster', { aquatic: 10, size: 10, nocturnal: 8 }),
    O('🐦‍🔥', 'A phoenix', { warmth: 10, energy: 8 }),
    O('🌏', 'The giant turtle that carries the world on its back in old myths', { longevity: 10, size: 10, armor: 9 }),
  ]),
  Q('deep', 'Your sense of humour?', [
    O('🌵', 'Dry: I say funny things with a straight face', { aquatic: 0, quirk: 4 }),
    O('🖤', 'Dark humour', { nocturnal: 8, quirk: 6 }),
    O('🤪', 'Silly and absurd', { quirk: 9, energy: 7 }),
    O('🥰', 'Kind jokes and wordplay', { boldness: 1, sociality: 6 }),
  ]),
  Q('deep', 'You have one free hour in a natural history museum. Where do you go?', [
    O('🦕', 'The dinosaur hall', { ancient: 10 }),
    O('🐋', 'The ocean-life gallery', { aquatic: 10, roaming: 7 }),
    O('🌴', 'The rainforest dome', { warmth: 10, aquatic: 5 }),
    O('🗝️', 'The room of strange and unusual objects', { quirk: 10 }),
  ]),
  Q('deep', 'Choose a real turtle skill you’d like to have.', [
    O('💨', 'Breathing underwater through my rear end (some turtles really do this)', { aquatic: 10, quirk: 10 }, { k: { 'side-neck-austral': 1 } }),
    O('🐽', 'A long, pig-like nose I can use as a snorkel', { aquatic: 9, quirk: 9 }, { k: { softshell: 1 } }),
    O('🪱', 'A tongue shaped like a worm to catch fish', { carnivory: 10, energy: 0 }, { k: { snapping: 1 } }),
    O('🥾', 'Walking hundreds of kilometres without getting tired', { roaming: 9, aquatic: 0 }, { k: { tortoise: 1 } }),
  ]),
  Q('deep', 'Pick a motto.', [
    O('🐢', '“Slow and steady wins the race.”', { energy: 1, longevity: 9 }, { k: { tortoise: 1 } }),
    O('🌊', '“Adapt to whatever happens.”', { adaptability: 9, aquatic: 8 }),
    O('🦷', '“Be brave and act first.”', { boldness: 10 }),
    O('⏳', '“I’ve survived everything.”', { ancient: 9, longevity: 10 }),
  ]),
  Q('deep', 'How would you like scientists to remember you?', [
    O('🌍', 'As the species that kept its whole ecosystem healthy', { carnivory: 2, sociality: 6, adaptability: 4 }),
    O('🏆', 'As the biggest that ever lived', { size: 10, ancient: 8 }),
    O('❓', 'As a mystery nobody ever solved', { nocturnal: 9, quirk: 7, adaptability: 1 }),
    O('🧬', 'As the one that survived everything', { adaptability: 10, armor: 8, ancient: 5 }),
  ]),
  Q('deep', 'Final question: which shell feels most like yours?', [
    O('🐢', 'A tall, rounded dome', { armor: 9, aquatic: 0 }, { k: { tortoise: 1 } }),
    O('🛶', 'A smooth, streamlined shell made for swimming fast', { aquatic: 10, energy: 9 }, { k: { sea: 1 } }),
    O('🥞', 'A flat, soft, leathery shell', { armor: 0, quirk: 6 }, { k: { softshell: 1 } }),
    O('🪨', 'A rough, spiky shell covered in moss', { boldness: 8, quirk: 7, ancient: 5 }, { k: { snapping: 1 } }),
    O('📦', 'A box with a hinge that closes completely', { armor: 10 }, { k: { 'pond-box': 1, 'asian-river': 1 } }),
  ]),
];

if (BASE_QUESTIONS.length !== QUESTION_COUNT) throw new Error(`Expected ${QUESTION_COUNT} questions, found ${BASE_QUESTIONS.length}`);

// returns a copy of the questions with fitted trait targets swapped in.
// tuning = { [questionIndex]: { text, options: { [optionIndex]: { trait: value } } } }
// a question whose text changed since the fit is left alone, its tuning is stale
export function applyTuning(questions, tuning = {}) {
  return questions.map((q, i) => {
    const tuned = tuning[i];
    if (!tuned || tuned.text !== q.text) return q;
    return { ...q, options: q.options.map((o, k) => (tuned.options[k] ? { ...o, t: { ...o.t, ...tuned.options[k] } } : o)) };
  });
}

export const QUESTIONS = applyTuning(BASE_QUESTIONS, OPTION_TUNING.questions);
