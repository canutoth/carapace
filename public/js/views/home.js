// home page: hero, resume banner, facts strip and family tiles

import { QUESTION_COUNT } from '../questions.js';
import { CATEGORIES, CATEGORY_COVERS } from '../catalog.js';
import { state } from '../state.js';
import { store, KEYS } from '../lib/store.js';
import { esc, fmt, article } from '../lib/text.js';
import { resultHref } from '../answers.js';
import { heroArt, waveArt } from '../ui/art.js';
import { photo } from '../ui/media.js';

function categoryTile(key) {
  const members = state.species.filter((s) => s.category === key);
  const pick = state.byId.get(CATEGORY_COVERS[key]);
  const cover = pick?.image ? pick : members.find((s) => s.image && !s.image.genusOnly);
  const name = esc(CATEGORIES[key].name).replace(/-/g, '‑'); // non breaking hyphens, no "Big-" / "headed" split
  return `<a class="cat-tile" href="#/catalog?cat=${key}">
      ${cover ? `<span class="cover">${photo(cover, { size: 'tile' })}</span>` : ''}
      <strong>${name}</strong><span>${members.length} species</span></a>`;
}

function resumeBanner() {
  const progress = store.get(KEYS.quiz);
  const answered = progress ? progress.answers.filter((a) => a != null).length : 0;
  if (answered) {
    return `<div><strong>You’re ${answered} of ${QUESTION_COUNT} questions along the beach.</strong><br><span class="muted">Your progress is saved on this device.</span></div><a class="btn small" href="#/quiz">Keep crawling →</a>`;
  }
  const last = store.get(KEYS.last);
  const s = last && state.byId.get(last.speciesId);
  if (!s) return '';
  return `<div><strong>Last time you were ${article(s.common)} ${esc(s.common)}.</strong><br><span class="muted">${esc(s.tagline)}</span></div><a class="btn small secondary" href="${resultHref(s.id, last.a, last.resultId)}">See my result</a>`;
}

export function viewHome(main) {
  const total = state.species.length;
  const living = state.species.filter((s) => !s.extinct).length;
  const inProgress = store.get(KEYS.quiz)?.answers.some((a) => a != null);
  const banner = resumeBanner();

  main.innerHTML = `
  <section class="hero">
    <div class="wrap hero-grid">
      <div>
        <h1>Which <em>turtle</em> are you?</h1>
        <p class="lede">${QUESTION_COUNT} questions. ${fmt(total)} species: every living turtle and tortoise, plus giants from deep time. One shell that fits you.</p>
        <div class="hero-cta">
          <a class="btn" href="#/quiz">${inProgress ? 'Continue my quiz →' : 'Start the quiz →'}</a>
          <a class="btn secondary" href="#/catalog">Browse the field guide</a>
        </div>
        <div class="hero-stats">
          <div><strong>${fmt(living)}</strong>living species</div>
          <div><strong>${fmt(total - living)}</strong>extinct &amp; fossil</div>
          <div><strong>${fmt(state.stats.total)}</strong>shells matched</div>
        </div>
      </div>
      <div class="hero-art">${heroArt()}</div>
    </div>
    <div class="waves" aria-hidden="true">${waveArt('#fbf3e2')}${waveArt('rgba(251,243,226,.5)')}</div>
  </section>
  ${banner ? `<div class="wrap"><div class="resume-banner">${banner}</div></div>` : ''}
  <section class="section">
    <div class="wrap">
      <div class="facts-strip">
        <a class="fact" href="#/quiz"><span class="num">${QUESTION_COUNT}</span><span class="what">questions</span><p>Seven short chapters about how you live, eat, travel and protect yourself.</p></a>
        <a class="fact" href="#/about"><span class="num">14</span><span class="what">traits</span><p>Your answers become a profile that is compared with each species’ real biology. It learns from feedback.</p></a>
        <a class="fact" href="#/catalog"><span class="num">${fmt(total)}</span><span class="what">species</span><p>Every living turtle and tortoise, plus fossils. Read about each one and leave an anonymous note.</p></a>
      </div>
    </div>
  </section>
  <section class="section" style="padding-top:0">
    <div class="wrap">
      <h2>Explore the shell families</h2>
      <p class="muted">Ten groups, from sea wanderers to Triassic trailblazers.</p>
      <div class="cat-strip">${Object.keys(CATEGORIES).map(categoryTile).join('')}</div>
    </div>
  </section>`;
}
