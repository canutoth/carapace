// entry point: loads the data, then a tiny hash router picks the view

import { QUESTIONS } from './questions.js';
import { calibrate } from './model.js';
import { state, setSpecies } from './state.js';
import { api } from './lib/api.js';
import { $$ } from './lib/dom.js';
import { esc } from './lib/text.js';
import { installPhotoFallback } from './ui/media.js';
import { viewHome } from './views/home.js';
import { viewQuiz } from './views/quiz.js';
import { viewResult } from './views/result.js';
import { viewCatalog } from './views/catalog.js';
import { viewSpecies } from './views/species.js';
import { viewAbout } from './views/about.js';
import { viewInvolved } from './views/involved.js';

const main = document.getElementById('main');
const DEFAULT_TITLE = 'Carapace · Which Turtle Are You?';

// which nav tab lights up for each page
const NAV_FOR = { '': 'home', result: 'quiz', species: 'catalog' };

const viewNotFound = () => {
  main.innerHTML = '<div class="narrow empty" style="padding:80px 0"><div class="big">🐢💨</div><h2>This turtle wandered off.</h2><p>We couldn’t find that page.</p><a class="btn" href="#/">Back to the beach</a></div>';
};

// "#/species/x?y=1" -> { page: 'species', arg: 'x', params }
function parseHash() {
  const [path, query = ''] = location.hash.replace(/^#\/?/, '').split('?');
  const [page = '', arg] = path.split('/').filter(Boolean).map(decodeURIComponent);
  return { page, arg, params: new URLSearchParams(query) };
}

function route() {
  const { page, arg, params } = parseHash();
  const nav = NAV_FOR[page] ?? page;
  $$('.nav a').forEach((a) => a.classList.toggle('active', a.dataset.nav === nav));
  document.title = DEFAULT_TITLE;
  document.onkeydown = null; // only the quiz listens to keys, it sets its own
  const known = state.byId.has(arg);

  if (!page) viewHome(main);
  else if (page === 'quiz') viewQuiz(main);
  else if (page === 'result' && known) viewResult(main, arg, params);
  else if (page === 'catalog') viewCatalog(main, params);
  else if (page === 'species' && known) viewSpecies(main, arg);
  else if (page === 'about') viewAbout(main);
  else if (page === 'get-involved') viewInvolved(main);
  else viewNotFound();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

async function boot() {
  main.innerHTML = '<div class="narrow thinking"><div class="egg"></div><p class="muted">Gathering turtles…</p></div>';
  const [species, params, stats] = await Promise.all([
    fetch('/data/species.json').then((r) => r.json()),
    api('/api/model').catch(() => null),
    api('/api/stats').catch(() => null),
  ]);
  setSpecies(species);
  // only trust the servers learned params if they were made for this model version,
  // an older server not restarted after an update would skew every score
  if (params?.alpha && params.version === state.params.version) state.params = params;
  else state.params.hub = calibrate(QUESTIONS, species); // offline fallback, same offsets the server uses
  if (stats) state.stats = stats;
  installPhotoFallback((id) => state.byId.get(id));
  window.addEventListener('hashchange', route);
  route();
}

boot().catch((e) => {
  main.innerHTML = `<div class="narrow empty"><h2>Something went wrong.</h2><p>${esc(e.message)}</p></div>`;
});
