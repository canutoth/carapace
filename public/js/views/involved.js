// get involved page: bug reports, suggestions, species requests, model math, feedback and contact
// still a placeholder, each row says what a channel will be for once its built

const CHANNELS = [
  ['🐞', 'Report a bug', 'Something broke, a page looks off, or a photo shows the wrong turtle. Tell me which page, what you expected and what happened instead. Mislabelled photos count as bugs: a <i>Cuora bourreti</i> filed as <i>Cuora galbinifrons</i> bothers anyone as much as a crash.'],
  ['💡', 'Suggest an improvement', 'New questions, features, pages, clearer wording. Anything that makes this more fun or more accurate. Small things too, I’d rather know :)'],
  ['🐢', 'Request a species or fix its info', 'A missing species, a recent split, or a range, diet or IUCN status that’s out of date. Please include a source (a paper, the IUCN Red List, the Turtle Taxonomy Working Group checklist). Turtle taxonomy changes a lot and every entry here should be traceable.'],
  ['🧮', 'Contribute to the model', 'The 14 traits, how each answer moves them and how feedback retrains the weights are all written down in <a href="#/about">How it works</a>. If you know ranking models or trait scoring, proposals for the math, the trait rubric or the training are very welcome, especially ones that come with a test.'],
  ['💬', 'Send feedback', 'What you thought of the quiz, your result or the field guide, the good and the bad. If your turtle felt wrong, tell me which one would have felt right.'],
  ['✉️', 'Contact the developer', 'For anything else: collaborations, questions or turtle pictures. Especially the latter. If you know the species and where it was taken, please say so. Other turtle things are just as welcome: plushies, drawings, fun facts, a documentary I should watch.'],
];

// one row per channel: icon, title + text, badge. texts are trusted html (for italic species names)
const card = ([icon, title, text]) => `<section class="panel channel">
    <div class="channel-ico" aria-hidden="true">${icon}</div>
    <div class="channel-body"><h3>${title}</h3><p class="muted">${text}</p></div>
    <span class="pill soon">Coming soon</span>
  </section>`;

export function viewInvolved(main) {
  document.title = 'Get involved · Carapace';
  main.innerHTML = `<div class="narrow prose" style="padding:48px 0">
    <h1>Get involved</h1>
    <div class="funfact wip" role="status"><span class="ico">🚧</span><div><strong>Under construction. Here’s what this page will let you do soon:</strong></div></div>
    <div class="channels">${CHANNELS.map(card).join('')}</div>
    <h2>In the meantime</h2>
    <p>You can already rate your match and find out which turtle you are on your result page. That feedback trains the model. You can also leave a comment on any species in the <a href="#/catalog">field guide</a>.</p>
    <p><a class="btn" href="#/quiz">Take the quiz →</a></p>
  </div>`;
}
