import { QUESTIONS, CHAPTERS } from './questions.js';
import {
  TRAITS, TRAIT_LABELS, REGIONS, CATEGORIES, STATUS, defaultParams, calibrate, buildProfile, rankSpecies, matchPercent, sharedTraits,
} from './model.js';
import { FAMILIES, SUBORDERS, HABITATS, DIETS } from './groups.js';

// ───────────────────────── state ─────────────────────────
const main = document.getElementById('main');
const LS_QUIZ = 'carapace.quiz.v1';
const LS_LAST = 'carapace.last.v1';
const LS_FEEDBACK = 'carapace.feedback.v1';
const CAT_ORDER = Object.keys(CATEGORIES);
const FAMILY_ORDER = Object.keys(FAMILIES);
/** Ways to arrange the field guide: each has a label, its ordered groups and a key function. */
const ARRANGE = {
  group: { label: 'Shell family', groups: () => CAT_ORDER.map((k) => ({ key: k, ...CATEGORIES[k], icon: '' })), of: (s) => s.category },
  taxonomy: { label: 'Taxonomy', groups: () => Object.entries(SUBORDERS).map(([k, v]) => ({ key: k, ...v, icon: '' })), of: (s) => s.groups.suborder },
  habitat: { label: 'Habitat', groups: () => Object.entries(HABITATS).map(([k, v]) => ({ key: k, ...v, icon: '' })), of: (s) => s.groups.habitat },
  diet: { label: 'Diet', groups: () => Object.entries(DIETS).map(([k, v]) => ({ key: k, ...v, icon: '' })), of: (s) => s.groups.diet },
};
/** Cover photo for each family tile on the home page: a well-known, clearly photographed member. */
const CAT_COVER = { sea: 'chelonia-mydas', tortoise: 'geochelone-elegans', 'pond-box': 'trachemys-scripta', 'asian-river': 'cuora-amboinensis',
  'mud-musk': 'sternotherus-odoratus', snapping: 'macrochelys-temminckii', softshell: 'carettochelys-insculpta',
  'side-neck-austral': 'chelus-fimbriata', 'side-neck-afro': 'podocnemis-expansa', prehistoric: 'archelon-ischyros' };
const CAT_HUE = { sea: 186, tortoise: 36, 'pond-box': 140, 'asian-river': 95, 'mud-musk': 25, snapping: 75, softshell: 160, 'side-neck-austral': 200, 'side-neck-afro': 55, prehistoric: 28 };

let SPECIES = [];
let BY_ID = new Map();
let PARAMS = defaultParams();
let STATS = { total: 0, counts: {}, comments: {}, feedback: 0 };
const catalogState = { q: '', by: 'group', cat: 'all', status: 'all', sort: 'az' };

const store = {
  get(k, fallback) { try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};

// ───────────────────────── helpers ─────────────────────────
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fold = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const fmt = (n) => Number(n || 0).toLocaleString('en');

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), 2600);
}

async function api(path, opts = {}) {
  const r = await fetch(path, { headers: { 'Content-Type': 'application/json' }, ...opts });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Request failed (${r.status})`);
  return data;
}

function hashCode(str) { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

const statusPill = (s) => `<span class="pill status-${s.status}" title="${esc(STATUS[s.status])}">${s.status === 'FOSSIL' ? '🦴 Fossil' : s.status === 'EX' ? '✝ Extinct' : esc(s.status)}</span>`;

/** Procedural top-down turtle illustration (used when no photo exists). */
function turtleArt(s, { bg = true } = {}) {
  const hue = (CAT_HUE[s.category] ?? 120) + (hashCode(s.id) % 30) - 15;
  const shell = `hsl(${hue} 45% 42%)`, rim = `hsl(${hue} 40% 28%)`, skin = `hsl(${(hue + 40) % 360} 30% 58%)`, line = `hsl(${hue} 50% 22%)`;
  const soft = s.category === 'softshell';
  const sea = s.category === 'sea' || (s.category === 'prehistoric' && s.traits.aquatic >= 9);
  const fl = sea ? 'rx="26" ry="9"' : 'rx="11" ry="8"';
  const neck = s.category === 'side-neck-austral' && s.traits.quirk >= 7 ? 44 : 22;
  const scutes = soft ? '' : `<g fill="none" stroke="${line}" stroke-width="3" stroke-linejoin="round" opacity=".75">
      <path d="M100 82 l16 9 v18 l-16 9 l-16 -9 v-18 z"/><path d="M100 82 v-26 M116 91 l22 -12 M116 109 l22 12 M100 118 v26 M84 109 l-22 12 M84 91 l-22 -12"/></g>`;
  return `<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Illustration of ${esc(s.common)}" preserveAspectRatio="xMidYMid slice">
    ${bg ? `<defs><radialGradient id="g${s.id}" cx="50%" cy="40%" r="75%"><stop offset="0" stop-color="hsl(${hue} 40% 92%)"/><stop offset="1" stop-color="hsl(${hue} 35% 78%)"/></radialGradient></defs><rect width="200" height="200" fill="url(#g${s.id})"/>` : ''}
    <g fill="${skin}">
      <ellipse cx="58" cy="72" ${fl} transform="rotate(-35 58 72)"/><ellipse cx="142" cy="72" ${fl} transform="rotate(35 142 72)"/>
      <ellipse cx="64" cy="138" rx="10" ry="7" transform="rotate(35 64 138)"/><ellipse cx="136" cy="138" rx="10" ry="7" transform="rotate(-35 136 138)"/>
      <rect x="93" y="${58 - neck}" width="14" height="${neck + 6}" rx="7"/><ellipse cx="100" cy="${56 - neck}" rx="13" ry="15"/>
      <path d="M100 150 l-5 16 h10 z"/>
    </g>
    <circle cx="94" cy="${50 - neck}" r="2.6" fill="${line}"/><circle cx="106" cy="${50 - neck}" r="2.6" fill="${line}"/>
    <ellipse cx="100" cy="100" rx="${soft ? 50 : 44}" ry="${soft ? 52 : 50}" fill="${rim}"/>
    <ellipse cx="100" cy="100" rx="${soft ? 46 : 38}" ry="${soft ? 48 : 44}" fill="${shell}"/>
    ${soft ? `<g fill="${rim}" opacity=".35">${[0, 1, 2, 3, 4, 5].map((i) => `<circle cx="${80 + (i % 3) * 20}" cy="${84 + Math.floor(i / 3) * 30}" r="4"/>`).join('')}</g>` : scutes}
  </svg>`;
}

/** `related: true` only on the species page header, whose caption explains a borrowed photo.
 *  Everywhere else a genus-level photo would repeat under several names, so the species gets
 *  its own illustration instead. */
function photo(s, { size = 'card', related = false } = {}) {
  if (!s.image || (s.image.genusOnly && !related)) return turtleArt(s);
  let src = s.image.src;
  if (size === 'thumb') src = src.replace(/\/\d+px-/, '/250px-'); // Wikimedia only serves standard widths (120, 250, 330, 500, 960…)
  if (size === 'tile') src = src.replace(/\/\d+px-/, '/500px-');
  return `<img src="${esc(src)}" alt="${esc(s.common)}" loading="lazy" decoding="async" data-fallback="${esc(s.id)}" referrerpolicy="no-referrer">`;
}
// swap broken photos for the illustration
document.addEventListener('error', (e) => {
  const img = e.target;
  if (img.tagName === 'IMG' && img.dataset.fallback && BY_ID.has(img.dataset.fallback)) {
    const tpl = document.createElement('template');
    tpl.innerHTML = turtleArt(BY_ID.get(img.dataset.fallback)).trim();
    img.replaceWith(tpl.content.firstChild);
  }
}, true);

function credit(s) {
  if (!s.image) return '<div class="credit">Illustration — no free photo available yet</div>';
  const c = s.image;
  const file = c.file ? `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(c.file)}` : s.wikiUrl;
  return `<div class="credit">${c.genusOnly ? `Photo shows a related <i>${esc(s.scientific.split(' ')[0])}</i> species · ` : ''}Photo: ${esc(c.artist || 'Wikimedia Commons')} · ${c.licenseUrl ? `<a href="${esc(c.licenseUrl)}" target="_blank" rel="noopener">${esc(c.license)}</a>` : esc(c.license || '')} · <a href="${esc(file)}" target="_blank" rel="noopener">source</a></div>`;
}

const encodeAnswers = (a) => a.map((v) => (v == null || v < 0 ? '-' : String(v))).join('');
const decodeAnswers = (str) => (str && str.length === QUESTIONS.length ? [...str].map((c) => (c === '-' ? null : Number(c))) : null);

function hatchlingSVG() {
  return `<svg viewBox="0 0 64 64"><g fill="#7fb069"><ellipse cx="14" cy="22" rx="6" ry="4" transform="rotate(-35 14 22)"/><ellipse cx="50" cy="22" rx="6" ry="4" transform="rotate(35 50 22)"/><ellipse cx="15" cy="46" rx="5" ry="3.5" transform="rotate(35 15 46)"/><ellipse cx="49" cy="46" rx="5" ry="3.5" transform="rotate(-35 49 46)"/><ellipse cx="32" cy="11" rx="6.5" ry="7.5"/></g><ellipse cx="32" cy="34" rx="16" ry="18" fill="#2f6b4f"/><ellipse cx="32" cy="34" rx="13" ry="15" fill="#4f8f5d"/><path d="M32 27 l5 3 v6 l-5 3 l-5 -3 v-6 z" fill="none" stroke="#2f6b4f" stroke-width="1.6"/></svg>`;
}

// ───────────────────────── router ─────────────────────────
function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [path, query = ''] = raw.split('?');
  return { parts: path.split('/').filter(Boolean).map(decodeURIComponent), params: new URLSearchParams(query) };
}

async function route() {
  const { parts, params } = parseHash();
  const [page, arg] = parts;
  $$('.nav a').forEach((a) => a.classList.toggle('active', a.dataset.nav === (page || 'home') || (page === 'result' && a.dataset.nav === 'quiz') || (page === 'species' && a.dataset.nav === 'catalog')));
  document.title = 'Carapace · Which Turtle Are You?';
  if (!page) viewHome();
  else if (page === 'quiz') viewQuiz();
  else if (page === 'result' && BY_ID.has(arg)) viewResult(arg, params);
  else if (page === 'catalog') viewCatalog(params);
  else if (page === 'species' && BY_ID.has(arg)) viewSpecies(arg);
  else if (page === 'about') viewAbout();
  else viewNotFound();
  if (!(page === 'catalog' && route.keepScroll)) window.scrollTo({ top: 0, behavior: 'instant' });
  route.keepScroll = false;
}

// ───────────────────────── home ─────────────────────────
function heroArt() {
  return `<svg viewBox="0 0 400 400" aria-hidden="true">
    <defs><radialGradient id="glow" cx="50%" cy="45%" r="50%"><stop offset="0" stop-color="#6fb7ad" stop-opacity=".45"/><stop offset="1" stop-color="#6fb7ad" stop-opacity="0"/></radialGradient></defs>
    <circle cx="200" cy="190" r="190" fill="url(#glow)"/>
    ${[60, 120, 300, 340, 250].map((x, i) => `<circle class="bubble" cx="${x}" cy="${330 - i * 10}" r="${4 + (i % 3) * 3}" fill="none" stroke="#bfe3dc" stroke-width="2" style="animation-delay:${i * 1.2}s"/>`).join('')}
    <g class="swimmer">
      <g fill="#7fb069">
        <ellipse class="flipper-l" cx="112" cy="150" rx="62" ry="20" transform="rotate(-30 112 150)"/>
        <ellipse class="flipper-r" cx="288" cy="150" rx="62" ry="20" transform="rotate(30 288 150)"/>
        <ellipse cx="140" cy="285" rx="26" ry="13" transform="rotate(40 140 285)"/>
        <ellipse cx="260" cy="285" rx="26" ry="13" transform="rotate(-40 260 285)"/>
        <ellipse cx="200" cy="88" rx="30" ry="36"/>
        <path d="M200 300 l-10 28 h20 z"/>
      </g>
      <circle cx="187" cy="78" r="5" fill="#0a2e2d"/><circle cx="213" cy="78" r="5" fill="#0a2e2d"/>
      <circle cx="189" cy="76" r="1.6" fill="#fff"/><circle cx="215" cy="76" r="1.6" fill="#fff"/>
      <ellipse cx="200" cy="205" rx="92" ry="104" fill="#2f6b4f"/>
      <ellipse cx="200" cy="205" rx="80" ry="92" fill="#d9a441"/>
      <g fill="none" stroke="#2f6b4f" stroke-width="7" stroke-linejoin="round">
        <path d="M200 160 l34 20 v40 l-34 20 l-34 -20 v-40 z"/>
        <path d="M200 160 v-46 M234 180 l40 -22 M234 220 l40 22 M200 240 v52 M166 220 l-40 22 M166 180 l-40 -22"/>
      </g>
      <g fill="#c98a3a" opacity=".45"><circle cx="200" cy="200" r="10"/><circle cx="150" cy="150" r="7"/><circle cx="250" cy="150" r="7"/><circle cx="150" cy="255" r="7"/><circle cx="250" cy="255" r="7"/></g>
    </g>
  </svg>`;
}

const waveSVG = (fill) => `<svg viewBox="0 0 2880 120" preserveAspectRatio="none"><path fill="${fill}" d="M0 60 C 240 10 480 110 720 60 S 1200 10 1440 60 S 1920 110 2160 60 S 2640 10 2880 60 V120 H0 Z"/></svg>`;

function viewHome() {
  const living = SPECIES.filter((s) => !s.extinct).length;
  const extinct = SPECIES.length - living;
  const prog = store.get(LS_QUIZ, null);
  const answered = prog ? prog.answers.filter((a) => a != null).length : 0;
  const last = store.get(LS_LAST, null);
  const lastSp = last && BY_ID.get(last.speciesId);
  const catTiles = CAT_ORDER.map((c) => {
    const list = SPECIES.filter((s) => s.category === c);
    const pick = BY_ID.get(CAT_COVER[c]);
    const cover = pick?.image ? pick : list.find((s) => s.image && !s.image.genusOnly);
    return `<a class="cat-tile" href="#/catalog?cat=${c}">
      ${cover ? `<span class="cover">${photo(cover, { size: 'tile' })}</span>` : ''}
      <strong>${esc(CATEGORIES[c].name).replace(/-/g, "\u2011")}</strong><span>${list.length} species</span></a>`; // non-breaking hyphens: no "Big-" / "headed" split
  }).join('');

  main.innerHTML = `
  <section class="hero">
    <div class="wrap hero-grid">
      <div>
        <h1>Which <em>turtle</em> are you?</h1>
        <p class="lede">67 questions. ${fmt(SPECIES.length)} species: every living turtle and tortoise, plus giants from deep time. One shell that fits you.</p>
        <div class="hero-cta">
          <a class="btn" href="#/quiz">${answered ? 'Continue my quiz →' : 'Start the quiz →'}</a>
          <a class="btn secondary" href="#/catalog">Browse the field guide</a>
        </div>
        <div class="hero-stats">
          <div><strong>${fmt(living)}</strong>living species</div>
          <div><strong>${fmt(extinct)}</strong>extinct &amp; fossil</div>
          <div><strong>${fmt(STATS.total)}</strong>shells matched</div>
        </div>
      </div>
      <div class="hero-art">${heroArt()}</div>
    </div>
    <div class="waves" aria-hidden="true">${waveSVG('#fbf3e2')}${waveSVG('rgba(251,243,226,.5)')}</div>
  </section>
  ${answered || lastSp ? `<div class="wrap"><div class="resume-banner">
      ${answered ? `<div><strong>You’re ${answered} of 67 questions along the beach.</strong><br><span class="muted">Your progress is saved on this device.</span></div><a class="btn small" href="#/quiz">Keep crawling →</a>`
        : `<div><strong>Last time you were ${/^[aeiou]/i.test(lastSp.common) ? 'an' : 'a'} ${esc(lastSp.common)}.</strong><br><span class="muted">${esc(lastSp.tagline)}</span></div><a class="btn small secondary" href="#/result/${lastSp.id}?a=${last.a}${last.resultId ? `&r=${last.resultId}` : ''}">See my result</a>`}
    </div></div>` : ''}
  <section class="section">
    <div class="wrap">
      <div class="facts-strip">
        <a class="fact" href="#/quiz"><span class="num">67</span><span class="what">questions</span><p>Seven short chapters about how you live, eat, travel and protect yourself.</p></a>
        <a class="fact" href="#/about"><span class="num">14</span><span class="what">traits</span><p>Your answers become a profile that is compared with each species’ real biology. It learns from feedback.</p></a>
        <a class="fact" href="#/catalog"><span class="num">${fmt(SPECIES.length)}</span><span class="what">species</span><p>Every living turtle and tortoise, plus fossils. Read about each one and leave an anonymous note.</p></a>
      </div>
    </div>
  </section>
  <section class="section" style="padding-top:0">
    <div class="wrap">
      <h2>Explore the shell families</h2>
      <p class="muted">Ten groups, from sea wanderers to Triassic trailblazers.</p>
      <div class="cat-strip">${catTiles}</div>
    </div>
  </section>`;
}

// ───────────────────────── quiz ─────────────────────────
const chapterIndex = (id) => CHAPTERS.findIndex((c) => c.id === id);
const CHAPTER_ICON = ['🥚', '🏝️', '🛡️', '🌿', '🫂', '🧭', '🦴'];

/** Display order of a question's options: a shuffle seeded by the question text, so it is
 *  random-looking (options aren't listed from one extreme to the other) but identical on
 *  every visit and for everyone. Answers are still stored by the option's real index. */
const ORDER_CACHE = new Map();
function optionOrder(q) {
  if (ORDER_CACHE.has(q.text)) return ORDER_CACHE.get(q.text);
  let seed = hashCode(q.text) || 1;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const main = Object.keys(q.options.find((o) => o.t)?.t || {})[0]; // the trait the question is mainly about
  const sorted = (order) => { // options would read from one extreme to the other
    const v = order.map((k) => q.options[k].t?.[main]).filter((x) => x != null);
    return v.length >= 3 && (v.every((x, i) => !i || x >= v[i - 1]) || v.every((x, i) => !i || x <= v[i - 1]));
  };
  let order;
  for (let tries = 0; tries < 20; tries++) {
    order = q.options.map((_, k) => k);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    if (!sorted(order) && order.some((k, i) => k !== i)) break;
  }
  ORDER_CACHE.set(q.text, order);
  return order;
}

function loadQuiz() {
  const s = store.get(LS_QUIZ, null);
  if (s && Array.isArray(s.answers) && s.answers.length === QUESTIONS.length) return s;
  return { answers: Array(QUESTIONS.length).fill(null), i: 0, intro: true };
}

function viewQuiz() {
  const state = loadQuiz();
  let busy = false;

  const renderProgress = () => {
    const done = state.answers.filter((a) => a != null).length;
    const pct = 4 + (state.i / QUESTIONS.length) * 80;
    const ci = chapterIndex(QUESTIONS[Math.min(state.i, QUESTIONS.length - 1)].chapter);
    return `
      <div class="beach" role="progressbar" aria-valuemin="0" aria-valuemax="67" aria-valuenow="${done}" aria-label="Quiz progress">
        <span class="nest">🥚</span>
        <div class="tracks" style="width:${pct - 4}%"></div>
        <div class="hatchling" style="left:${pct + 2}%">${hatchlingSVG()}</div>
      </div>
      <div class="progress-meta">
        <span>Question ${Math.min(state.i + 1, 67)} of 67</span>
        <span class="chapter-dots" aria-hidden="true">${CHAPTERS.map((_, k) => `<span class="${k < ci ? 'done' : k === ci ? 'now' : ''}"></span>`).join('')}</span>
        <span>${Math.round((done / 67) * 100)}% to the sea</span>
      </div>`;
  };

  const save = () => store.set(LS_QUIZ, state);

  const render = () => {
    const q = QUESTIONS[state.i];
    const ci = chapterIndex(q.chapter);
    const firstOfChapter = state.i === 0 || QUESTIONS[state.i - 1].chapter !== q.chapter;
    if (firstOfChapter && state.intro) {
      const ch = CHAPTERS[ci];
      main.innerHTML = `<div class="narrow quiz-shell">${renderProgress()}
        <div class="qcard chapter-card slide-in">
          <div class="big">${CHAPTER_ICON[ci]}</div>
          <span class="eyebrow">Chapter ${ci + 1} of ${CHAPTERS.length}</span>
          <h2>${esc(ch.title)}</h2>
          <p class="muted" style="max-width:44ch;margin:0 auto 24px">${esc(ch.subtitle)}</p>
          <button class="btn" id="go">${ci === 0 ? 'Crack the egg' : 'Keep paddling'} →</button>
        </div>
        <div class="quiz-nav">${state.i > 0 ? '<button class="btn ghost" id="back">← Back</button>' : '<span></span>'}<button class="btn ghost" id="restart">Start over</button></div>
      </div>`;
      $('#go').onclick = () => { state.intro = false; save(); render(); };
      $('#go').focus();
      bindNav();
      return;
    }
    const chosen = state.answers[state.i];
    main.innerHTML = `<div class="narrow quiz-shell">${renderProgress()}
      <div class="qcard slide-in" aria-live="polite">
        <div class="eyebrow">${CHAPTER_ICON[ci]} ${esc(CHAPTERS[ci].title)}</div>
        <h2 id="qtext">${esc(q.text)}</h2>
        <div class="options" role="radiogroup" aria-labelledby="qtext">
          ${optionOrder(q).map((k, pos) => { const o = q.options[k]; return `<button class="option${chosen === k ? ' selected' : ''}" role="radio" aria-checked="${chosen === k}" data-k="${k}">
            <span class="ico" aria-hidden="true">${o.icon}</span><span>${esc(o.label)}</span><span class="key" aria-hidden="true">${pos + 1}</span></button>`; }).join('')}
        </div>
      </div>
      <div class="quiz-nav">
        ${state.i > 0 ? '<button class="btn ghost" id="back">← Back</button>' : '<span></span>'}
        <span>${chosen != null && state.i < QUESTIONS.length - 1 ? '<button class="btn ghost" id="next">Next →</button>' : ''}<button class="btn ghost" id="restart">Start over</button></span>
      </div>
    </div>`;
    $$('.option').forEach((b) => (b.onclick = () => choose(Number(b.dataset.k))));
    bindNav();
  };

  const bindNav = () => {
    const back = $('#back');
    if (back) back.onclick = goBack;
    const next = $('#next');
    if (next) next.onclick = () => { state.i++; state.intro = true; save(); render(); };
    $('#restart').onclick = () => {
      if (!confirm('Start the quiz over from the very first question?')) return;
      Object.assign(state, { answers: Array(QUESTIONS.length).fill(null), i: 0, intro: true });
      save(); render();
    };
  };

  const goBack = () => {
    if (state.i === 0 && !state.intro) { state.intro = true; save(); return render(); }
    if (state.i === 0) return;
    state.i--; state.intro = false; save(); render();
  };

  const choose = (k) => {
    if (busy) return;
    busy = true;
    state.answers[state.i] = k;
    const btn = $(`.option[data-k="${k}"]`);
    $$('.option').forEach((b) => b.classList.remove('selected'));
    btn?.classList.add('selected', 'pop');
    save();
    setTimeout(() => {
      busy = false;
      if (state.i === QUESTIONS.length - 1) return finish();
      state.i++;
      state.intro = true;
      save(); render();
    }, 260);
  };

  const finish = async () => {
    const answers = state.answers;
    const missing = answers.findIndex((a) => a == null);
    if (missing >= 0) { state.i = missing; state.intro = false; save(); toast('One question was skipped — answer it to hatch your result.'); return render(); }
    main.innerHTML = `<div class="narrow thinking"><div class="egg"></div><h2>Your egg is hatching…</h2><p class="muted">Comparing your shell-print with ${fmt(SPECIES.length)} species.</p></div>`;
    const profile = buildProfile(QUESTIONS, answers);
    const top = rankSpecies(profile, SPECIES, PARAMS)[0].species;
    let resultId = null;
    try { resultId = (await api('/api/results', { method: 'POST', body: JSON.stringify({ answers }) })).resultId; } catch { /* offline is fine */ }
    await new Promise((r) => setTimeout(r, 1600));
    const a = encodeAnswers(answers);
    store.set(LS_LAST, { speciesId: top.id, a, resultId, at: Date.now() });
    store.del(LS_QUIZ);
    STATS.total++; STATS.counts[top.id] = (STATS.counts[top.id] || 0) + 1;
    location.hash = `#/result/${top.id}?a=${a}${resultId ? `&r=${resultId}` : ''}`;
  };

  document.onkeydown = (e) => {
    if (!location.hash.startsWith('#/quiz') || e.target.matches?.('input, textarea')) return;
    const n = Number(e.key);
    const opts = $$('.option');
    if (n >= 1 && n <= opts.length) { e.preventDefault(); choose(Number(opts[n - 1].dataset.k)); }
    else if ((e.key === 'ArrowLeft' || e.key === 'Backspace') && $('#back')) { e.preventDefault(); goBack(); }
    else if (e.key === 'Enter' && $('#go')) { e.preventDefault(); $('#go').click(); }
  };
  render();
}

// ───────────────────────── result ─────────────────────────
function traitBars(s, profile) {
  return `<div class="legend"><span><i style="background:linear-gradient(90deg,#7fb069,#2f6b4f)"></i>${esc(s.common)}</span>${profile ? '<span><i style="background:#d9a441"></i>You</span>' : ''}</div>
  <div class="traits">${TRAITS.map((t) => `<div class="trait-row"><span class="l">${TRAIT_LABELS[t][0]}</span>
    <div class="track"><div class="them" style="width:${s.traits[t] * 10}%"></div>${profile ? `<div class="you" style="left:${profile.u[t] * 10}%" title="You: ${profile.u[t].toFixed(1)}"></div>` : ''}</div>
    <span>${TRAIT_LABELS[t][1]}</span></div>`).join('')}</div>`;
}

function runnerRow(row, href) {
  const s = row.species;
  return `<a class="runner" href="${href || `#/species/${s.id}`}"><span class="thumb">${photo(s, { size: 'thumb' })}</span>
    <span><strong>${esc(s.common)}</strong><small>${esc(s.tagline)}</small></span><span class="pct">${matchPercent(row)}%</span></a>`;
}

function viewResult(id, params) {
  const s = BY_ID.get(id);
  const answers = decodeAnswers(params.get('a'));
  const resultId = params.get('r');
  const profile = answers ? buildProfile(QUESTIONS, answers) : null;
  const ranked = profile ? rankSpecies(profile, SPECIES, PARAMS) : null;
  const me = ranked?.find((r) => r.species.id === id);
  const runners = ranked ? ranked.filter((r) => r.species.id !== id).slice(0, 5) : [];
  const why = profile ? sharedTraits(profile, s, 3) : [];
  const sameCount = STATS.counts[id] || 0;
  const share = STATS.total ? Math.max(0.1, (sameCount / STATS.total) * 100) : 0;
  const fbDone = store.get(LS_FEEDBACK, {})[resultId];
  document.title = `I’m ${/^[aeiou]/i.test(s.common) ? 'an' : 'a'} ${s.common}! · Carapace`;

  main.innerHTML = `
  <section class="result-hero"><div class="wrap" style="position:relative">
    <div class="eyebrow">${profile ? 'Your inner turtle is…' : 'Someone’s inner turtle is…'}</div>
    <h1>The ${esc(s.common)}</h1>
    <div class="sci">${esc(s.scientific)} · ${esc(CATEGORIES[s.category].name)}${s.extinct ? ` · ${esc(s.era)}` : ''}</div>
  </div></section>
  <div class="wrap">
    <article class="result-card">
      <div class="photo">${me ? `<div class="match-badge">${matchPercent(me)}%<small>match</small></div>` : ''}${photo(s, { size: 'large' })}</div>
      <div class="body">
        <div class="tagline">${esc(s.tagline)}</div>
        <p class="personality">${esc(s.personality)}</p>
        <ul class="strengths">${s.strengths.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        <p class="growth"><strong>Watch your shell:</strong> ${esc(s.growth)}</p>
        ${why.length ? `<div class="in-common"><span>What you have in common</span>${why.map((w) => `<span class="pill">${esc(w.label)}</span>`).join('')}</div>` : ''}
        <p class="muted" style="margin-top:16px"><strong>Fun fact:</strong> ${esc(s.funFact)}</p>
        ${profile ? `<p class="muted small-note">${sameCount ? `${share < 1 ? 'Fewer than 1%' : `${share.toFixed(0)}%`} of the ${fmt(STATS.total)} people who took the quiz got the ${esc(s.common)} too.` : `You’re the first person to get the ${esc(s.common)}. Rare shell!`}</p>` : ''}
        <div class="result-actions">
          <a class="btn" href="#/species/${s.id}">Read all about your turtle →</a>
          <button class="btn secondary" id="share">Copy share link</button>
          <a class="btn ghost" href="#/quiz" id="retake">Retake quiz</a>
        </div>
      </div>
    </article>

    ${profile ? `<section class="panel">
        <h3>Your shell-mates</h3>
        <p class="muted">Your next-closest turtles.</p>
        <div class="runners wide">${runners.map((r) => runnerRow(r)).join('')}</div>
      </section>
    <section class="panel">
      <h3>Your shell-print vs. the ${esc(s.common)}</h3>
      ${traitBars(s, profile)}
    </section>
    ${resultId ? `<section class="panel feedback" id="feedback">
      ${fbDone ? '<h3>Thanks for helping the model learn!</h3><p class="muted">Your feedback has been added to the training set.</p>' : `
      <h3>Does this shell fit?</h3>
      <p class="muted">Every rating re-trains the decision model, so future quiz-takers get better matches.</p>
      <div class="stars" role="radiogroup" aria-label="How well does this result fit you?">${[1, 2, 3, 4, 5].map((n) => `<button data-n="${n}" aria-label="${n} out of 5">🐢</button>`).join('')}</div>
      <div id="fb-more" hidden>
        <p><strong>Feel more like one of these?</strong> <span class="muted">(optional)</span></p>
        <div class="chooser">${runners.map((r) => `<button class="chip" data-id="${r.species.id}">${esc(r.species.common)}</button>`).join('')}</div>
        <div class="search" style="max-width:420px"><span class="mag">🔎</span><input id="fb-search" list="fb-list" placeholder="…or search any species"></div>
        <datalist id="fb-list">${SPECIES.map((x) => `<option value="${esc(x.common)} (${esc(x.scientific)})">`).join('')}</datalist>
        <div style="margin-top:16px"><button class="btn small" id="fb-send">Send feedback</button></div>
      </div>`}
    </section>` : ''}` : `
    <section class="panel" style="text-align:center"><h3>Which turtle are <em>you</em>?</h3><p class="muted">Take the 67-question quiz and find out.</p><a class="btn" href="#/quiz">Start the quiz →</a></section>`}
  </div>`;

  $('#share').onclick = async () => {
    const url = location.href.replace(/&r=\d+/, '');
    try { await navigator.clipboard.writeText(url); toast('Link copied. Go share your shell!'); } catch { prompt('Copy this link:', url); }
  };
  $('#retake').onclick = () => store.del(LS_QUIZ);

  if (resultId && !fbDone) {
    let rating = 0, chosen = null;
    $$('.stars button').forEach((b) => (b.onclick = () => {
      rating = Number(b.dataset.n);
      $$('.stars button').forEach((x) => x.classList.toggle('on', Number(x.dataset.n) <= rating));
      $('#fb-more').hidden = false;
    }));
    $$('.chooser .chip').forEach((c) => (c.onclick = () => {
      chosen = c.classList.contains('on') ? null : c.dataset.id;
      $$('.chooser .chip').forEach((x) => x.classList.toggle('on', x.dataset.id === chosen));
      $('#fb-search').value = '';
    }));
    $('#fb-search').oninput = (e) => {
      const m = e.target.value.match(/\(([^)]+)\)\s*$/);
      const hit = m && SPECIES.find((x) => x.scientific === m[1]);
      if (hit) { chosen = hit.id; $$('.chooser .chip').forEach((x) => x.classList.remove('on')); }
    };
    $('#fb-send').onclick = async () => {
      if (!rating) return toast('Pick a rating first.');
      try {
        await api(`/api/results/${resultId}/feedback`, { method: 'POST', body: JSON.stringify({ rating, chosen: chosen !== id ? chosen : null }) });
        const fb = store.get(LS_FEEDBACK, {}); fb[resultId] = true; store.set(LS_FEEDBACK, fb);
        $('#feedback').innerHTML = '<h3>Thanks for helping the model learn!</h3><p class="muted">Your feedback has been added to the training set and the model is re-training now.</p>';
        STATS.feedback++;
      } catch (err) { toast(err.message); }
    };
  }
}

// ───────────────────────── catalog ─────────────────────────
function searchText(s) {
  const g = s.groups;
  return s._hay ||= fold([s.common, s.scientific, s.family, FAMILIES[s.family]?.[0], SUBORDERS[g.suborder].name, SUBORDERS[g.suborder].sci, HABITATS[g.habitat].name, DIETS[g.diet].name,
    s.range, s.habitat, s.diet, s.tagline, CATEGORIES[s.category].name, REGIONS[s.region], STATUS[s.status], s.extinct ? 'extinct fossil prehistoric' : 'living'].join(' '));
}

function highlight(text, tokens) {
  let out = esc(text);
  for (const t of tokens) {
    if (t.length < 2) continue;
    const f = fold(text);
    const idx = f.indexOf(t);
    if (idx >= 0) {
      const orig = text.slice(idx, idx + t.length);
      out = out.replace(esc(orig), `<mark>${esc(orig)}</mark>`);
    }
  }
  return out;
}

function filterSpecies() {
  const tokens = fold(catalogState.q).split(/\s+/).filter(Boolean);
  let list = SPECIES.filter((s) => tokens.every((t) => searchText(s).includes(t)));
  if (catalogState.cat !== 'all') list = list.filter((s) => ARRANGE[catalogState.by].of(s) === catalogState.cat);
  if (catalogState.status === 'living') list = list.filter((s) => !s.extinct);
  else if (catalogState.status === 'extinct') list = list.filter((s) => s.extinct);
  else if (catalogState.status === 'threatened') list = list.filter((s) => ['CR', 'EN', 'VU'].includes(s.status));
  const sorters = {
    az: (a, b) => a.common.localeCompare(b.common),
    sci: (a, b) => a.scientific.localeCompare(b.scientific),
    popular: (a, b) => (STATS.counts[b.id] || 0) - (STATS.counts[a.id] || 0) || a.common.localeCompare(b.common),
    comments: (a, b) => (STATS.comments[b.id] || 0) - (STATS.comments[a.id] || 0) || a.common.localeCompare(b.common),
    size: (a, b) => b.traits.size - a.traits.size || a.common.localeCompare(b.common),
  };
  list.sort(sorters[catalogState.sort] || sorters.az);
  return { list, tokens };
}

function card(s, tokens) {
  const n = STATS.counts[s.id] || 0, c = STATS.comments[s.id] || 0;
  return `<a class="card" href="#/species/${s.id}">
    <div class="img">${photo(s)}${statusPill(s)}</div>
    <div class="meta"><h3>${highlight(s.common, tokens)}</h3><span class="sci">${highlight(s.scientific, tokens)}</span>
    <div class="foot"><span title="People matched">🐢 ${fmt(n)}</span><span title="Comments">💬 ${fmt(c)}</span><span>${esc(REGIONS[s.region])}</span></div></div></a>`;
}

function renderCatalogResults() {
  const { list, tokens } = filterSpecies();
  const box = $('#catalog-results');
  if (!box) return;
  $('#result-count').textContent = `${list.length} of ${SPECIES.length} species${catalogState.q ? ` matching “${catalogState.q}”` : ''}`;
  if (!list.length) {
    box.innerHTML = `<div class="empty"><h3>No turtles under that rock.</h3><p>Try a common name, a scientific name, a family, or a place like “Amazon” or “Madagascar”.</p></div>`;
    return;
  }
  const A = ARRANGE[catalogState.by];
  const groups = A.groups().filter((g) => catalogState.cat === 'all' || g.key === catalogState.cat);
  const grid = (items) => `<div class="grid">${items.map((s) => card(s, tokens)).join('')}</div>`;
  box.innerHTML = groups.map((g) => {
    const items = list.filter((s) => A.of(s) === g.key);
    if (!items.length) return '';
    let body = grid(items);
    if (catalogState.by === 'taxonomy') { // nest by family, in the table order of groups.js
      const rank = (f) => (FAMILY_ORDER.indexOf(f) + 1) || 999;
      const fams = [...new Set(items.map((s) => s.family))].sort((a, b) => rank(a) - rank(b));
      body = fams.map((f) => {
        const famItems = items.filter((s) => s.family === f);
        return `<div class="fam-block"><h3 class="fam-head">${esc(FAMILIES[f]?.[0] || f)} <i>${esc(f)}</i><span class="pill">${famItems.length}</span></h3>${grid(famItems)}</div>`;
      }).join('');
    }
    return `<section class="cat-section" id="cat-${g.key}"><header><h2>${g.icon ? `${g.icon} ` : ''}${esc(g.name)}${g.sci ? ` <i class="sub-sci">${esc(g.sci)}</i>` : ''}</h2><span class="pill">${items.length}</span><p>${esc(g.blurb)}</p></header>
      ${body}</section>`;
  }).join('');
}

function syncCatalogHash() {
  const p = new URLSearchParams();
  if (catalogState.q) p.set('q', catalogState.q);
  if (catalogState.by !== 'group') p.set('by', catalogState.by);
  if (catalogState.cat !== 'all') p.set('cat', catalogState.cat);
  if (catalogState.status !== 'all') p.set('status', catalogState.status);
  if (catalogState.sort !== 'az') p.set('sort', catalogState.sort);
  const qs = p.toString();
  history.replaceState(null, '', `#/catalog${qs ? `?${qs}` : ''}`);
}

function viewCatalog(params) {
  catalogState.q = params.get('q') || '';
  catalogState.by = ARRANGE[params.get('by')] ? params.get('by') : 'group';
  catalogState.cat = ARRANGE[catalogState.by].groups().some((g) => g.key === params.get('cat')) ? params.get('cat') : 'all';
  catalogState.status = params.get('status') || 'all';
  catalogState.sort = params.get('sort') || 'az';
  main.innerHTML = `
  <section class="catalog-head"><div class="wrap">
    <h1>The Field Guide</h1>
    <p>Every turtle we know of: ${fmt(SPECIES.filter((s) => !s.extinct).length)} living species and ${fmt(SPECIES.filter((s) => s.extinct).length)} that have vanished, from Triassic pioneers to tortoises lost in living memory. Tap any shell to read its story and leave a note.</p>
  </div></section>
  <div class="wrap">
    <div class="toolbar">
      <div class="search"><span class="mag">🔎</span><input id="q" type="search" placeholder="Search by name, scientific name, family, place…" value="${esc(catalogState.q)}" autocomplete="off" aria-label="Search species"></div>
      <div class="arrange" role="group" aria-label="Arrange species by">
        <span class="arrange-label">Arrange by</span>
        ${Object.entries(ARRANGE).map(([k, a]) => `<button class="seg${catalogState.by === k ? ' on' : ''}" data-by="${k}" aria-pressed="${catalogState.by === k}">${a.label}</button>`).join('')}
      </div>
      <div class="filters">
        <span id="group-chips" class="group-chips"></span>
        <span class="spacer"></span>
        <select id="status" aria-label="Filter by status">
          <option value="all">All statuses</option><option value="living">Living</option><option value="threatened">Threatened (CR/EN/VU)</option><option value="extinct">Extinct &amp; fossil</option>
        </select>
        <select id="sort" aria-label="Sort">
          <option value="az">A → Z</option><option value="sci">Scientific name</option><option value="popular">Most matched</option><option value="comments">Most discussed</option><option value="size">Biggest first</option>
        </select>
      </div>
    </div>
    <p class="result-count" id="result-count"></p>
    <div id="catalog-results"></div>
  </div>`;
  $('#status').value = catalogState.status;
  $('#sort').value = catalogState.sort;
  let t;
  $('#q').oninput = (e) => { clearTimeout(t); t = setTimeout(() => { catalogState.q = e.target.value.trim(); syncCatalogHash(); renderCatalogResults(); }, 120); };
  const renderChips = () => {
    const A = ARRANGE[catalogState.by];
    const chip = (key, label, n) => `<button class="chip${catalogState.cat === key ? ' on' : ''}" data-cat="${key}">${label}<span class="n">${n}</span></button>`;
    $('#group-chips').innerHTML = chip('all', 'All', SPECIES.length)
      + A.groups().map((g) => chip(g.key, `${g.icon ? `${g.icon} ` : ''}${esc(g.name)}`, SPECIES.filter((s) => A.of(s) === g.key).length)).join('');
    $$('#group-chips .chip').forEach((b) => (b.onclick = () => {
      catalogState.cat = b.dataset.cat;
      $$('#group-chips .chip').forEach((x) => x.classList.toggle('on', x === b));
      syncCatalogHash(); renderCatalogResults();
    }));
  };
  $$('.arrange .seg').forEach((b) => (b.onclick = () => {
    if (catalogState.by === b.dataset.by) return;
    catalogState.by = b.dataset.by;
    catalogState.cat = 'all';
    $$('.arrange .seg').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
    renderChips(); syncCatalogHash(); renderCatalogResults();
  }));
  renderChips();
  $('#status').onchange = (e) => { catalogState.status = e.target.value; syncCatalogHash(); renderCatalogResults(); };
  $('#sort').onchange = (e) => { catalogState.sort = e.target.value; syncCatalogHash(); renderCatalogResults(); };
  renderCatalogResults();
  if (catalogState.q) $('#q').focus();
}

// ───────────────────────── species ─────────────────────────
/** A turtle on the comment's own colour. The hue is picked at random once, when the comment is
 *  posted, and stored with it on the server, so the same comment always looks the same. */
function avatar(c) {
  const hue = Number.isInteger(c.hue) ? c.hue : hashCode(String(c.id)) % 360; // fallback for comments from an older server
  return `<span class="av" aria-hidden="true" style="background:hsl(${hue} 60% 85%)">🐢</span>`;
}
function timeAgo(ms) {
  const s = Math.round((Date.now() - ms) / 1000);
  if (s < 60) return 'just now';
  const units = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]];
  for (const [u, n] of units) if (s >= n) { const v = Math.floor(s / n); return `${v} ${u}${v > 1 ? 's' : ''} ago`; }
  return 'just now';
}
function commentHTML(c, isNew = false) {
  return `<div class="comment${isNew ? ' new' : ''}" data-id="${c.id}">${avatar(c)}<div style="flex:1;min-width:0"><span class="who">${esc(c.name)}</span><span class="when">${timeAgo(c.created_at)}</span><p>${esc(c.body)}</p></div><button class="report" data-id="${c.id}" title="Report this comment">Report</button></div>`;
}

function similar(s, n = 4) {
  return SPECIES.filter((x) => x.id !== s.id)
    .map((x) => ({ x, d: TRAITS.reduce((acc, t) => acc + (x.traits[t] - s.traits[t]) ** 2, 0) + (x.category === s.category ? 0 : 25) }))
    .sort((a, b) => a.d - b.d).slice(0, n).map((r) => r.x);
}


// Diet icons: the FIRST matching rule wins, so specific words come before generic ones
// ("jellyfish" before "fish", "grasshopper" before "grass", "seedling" before "seed").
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
const foodIcon = (text) => (FOOD_ICONS.find(([re]) => re.test(text.toLowerCase())) || [null, '🍽️'])[1];

// Habitat icons. Special phrases first (where the last word would mislead), then the rule that
// matches the LAST habitat word wins, because in English the main noun comes last:
// "Forest ponds" → pond, "Desert rivers" → river, "Coastal scrub" → scrub.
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
  [/islands?|atolls?/, '🏝️'], [/burrows?|caves?|\bdens?\b/, '🕳️']];
function habIcon(text) {
  const t = text.toLowerCase().replace(/\(.*?\)/g, ''); // ignore notes such as "(nesting)"
  for (const [re, icon] of HAB_SPECIAL) if (re.test(t)) return icon;
  let best = '📍', bestEnd = -1;
  for (const [re, icon] of HAB_ICONS) {
    const all = new RegExp(re.source, 'g');
    for (let m; (m = all.exec(t));) if (m.index + m[0].length > bestEnd) { bestEnd = m.index + m[0].length; best = icon; }
  }
  return best;
}

function detailsHTML(s, d) {
  const sizeOnly = s.size.replace(/\s*(,|;|\band\b)\s*[a-z ~]*\d[\d.,–+\- ]*\s*(kg|g|t|tonnes?|lb)\+?(\s*\([^)]*\))?$/i, ''); // weight has its own box
  const stats = [['📏', 'Size', sizeOnly], ['⚖️', 'Weight', d.weight], ['⏳', 'Lifespan', s.lifespan], ['🐢', 'Population', d.population],
    ['🥚', 'Clutch', d.clutch], ['📍', 'Range', s.range]];
  const consTitle = s.status === 'FOSSIL' ? 'Discovery & significance' : s.status === 'EX' ? 'How it was lost' : 'Conservation';
  const threatTitle = s.status === 'FOSSIL' ? 'Challenges it faced' : s.status === 'EX' ? 'Why it vanished' : 'Threats';
  const reproTitle = s.status === 'FOSSIL' ? 'Life cycle (what we know)' : 'Nesting & life cycle';
  return `
    <section class="panel stats-panel"><h3>At a glance</h3>
      <div class="stats">${stats.map(([i, k, v]) => `<div class="stat"><span class="i">${i}</span><span class="k">${k}</span><span class="v">${esc(v)}</span></div>`).join('')}</div>
    </section>
    <section class="panel prose-panel"><h3>Appearance</h3><p>${esc(d.appearance)}</p></section>
    <div class="two-col">
      <section class="panel"><h3>What it eats</h3><div class="tiles">${d.dietItems.map((x) => `<span class="tile"><span>${foodIcon(x)}</span>${esc(x)}</span>`).join('')}</div></section>
      <section class="panel"><h3>Where it lives</h3><div class="tiles">${d.habitats.map((x) => `<span class="tile"><span>${habIcon(x)}</span>${esc(x)}</span>`).join('')}</div></section>
    </div>
    <section class="panel prose-panel"><h3>Behaviour</h3><p>${esc(d.behavior)}</p></section>
    <section class="panel prose-panel"><h3>${reproTitle}</h3><p>${esc(d.reproduction)}</p></section>
    ${d.threats.length ? `<section class="panel"><h3>${threatTitle}</h3><ul class="threats">${d.threats.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></section>` : ''}
    <section class="panel prose-panel cons cons-${s.status}"><h3>${consTitle} ${s.extinct ? '' : statusPill(s)}</h3><p>${esc(d.conservation)}</p></section>`;
}

function viewSpecies(id) {
  const s = BY_ID.get(id);
  document.title = `${s.common} (${s.scientific}) · Carapace`;
  const last = store.get(LS_LAST, null);
  const lastAnswers = last && decodeAnswers(last.a);
  const myProfile = lastAnswers ? buildProfile(QUESTIONS, lastAnswers) : null;
  const isMine = last?.speciesId === id;
  const n = STATS.counts[id] || 0;
  const facts = [['Range', s.range], ['Habitat', s.habitat], ['Size', s.size], ['Diet', s.diet], ['Lifespan', s.lifespan], ['Family', `${s.family} (${FAMILIES[s.family]?.[0] || 'family'})`], ['Suborder', SUBORDERS[s.groups.suborder].name], ['Region', REGIONS[s.region]], ['Status', STATUS[s.status]]];
  if (s.era) facts.splice(0, 0, ['Lived', s.era]);

  main.innerHTML = `
  <section class="sp-hero">
    <div class="bg">${photo(s, { size: 'large', related: true })}</div>
    ${credit(s)}
    <div class="wrap">
      <div class="crumbs"><a href="#/catalog">Field guide</a> › <a href="#/catalog?cat=${s.category}">${esc(CATEGORIES[s.category].name)}</a></div>
      <h1>${esc(s.common)}</h1>
      <div class="sci">${esc(s.scientific)}</div>
      <div class="pills">${statusPill(s)}<span class="pill">${esc(CATEGORIES[s.category].name)}</span><span class="pill">📍 ${esc(REGIONS[s.region])}</span><a class="pill" href="#/catalog?by=habitat&cat=${s.groups.habitat}">${esc(HABITATS[s.groups.habitat].name)}</a><a class="pill" href="#/catalog?by=diet&cat=${s.groups.diet}">${esc(DIETS[s.groups.diet].name)}</a>${isMine ? '<span class="pill" style="background:#d9a441">⭐ Your turtle</span>' : ''}</div>
    </div>
  </section>
  <div class="wrap sp-layout">
    <div>
      <p class="lead-text">${esc(s.description)}</p>
      <div class="funfact"><span class="ico">💡</span><div><strong>Shell-shocking fact:</strong> ${esc(s.funFact)}</div></div>
      <div id="details">${s.hasDetails ? '<p class="muted">Loading field notes…</p>' : ''}</div>

      <section class="persona">
        <h3>If you’re ${/^[aeiou]/i.test(s.common) ? 'an' : 'a'} ${esc(s.common)}…</h3>
        <div class="tagline">${esc(s.tagline)}</div>
        <p>${esc(s.personality)}</p>
        <ul class="strengths">${s.strengths.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        <p style="margin:0;opacity:.85"><strong style="color:var(--shell-500)">Watch your shell:</strong> ${esc(s.growth)}</p>
      </section>

      <section class="panel">
        <h3>Shell-print</h3>
        <p class="muted">The 14 traits the quiz uses, scored from this species’ real biology.${myProfile ? ' The gold dot is you, from your last quiz.' : ''}</p>
        ${traitBars(s, myProfile)}
      </section>

      <section class="panel comments" id="comments">
        <h2>💬 Turtle talk <span class="pill" id="ccount">…</span></h2>
        <form class="comment-form" id="cform" autocomplete="off">
          <input name="name" maxlength="40" placeholder="Nickname (optional, defaults to Anonymous Hatchling)" aria-label="Nickname">
          <textarea name="body" maxlength="1000" required placeholder="Share a sighting, a fact, or why this is your turtle…" aria-label="Comment"></textarea>
          <div class="hp" aria-hidden="true"><label>Website <input name="website" tabindex="-1"></label></div>
          <div class="row"><span class="count" id="ccounter">0 / 1000 · No account needed, totally anonymous</span><button class="btn small" type="submit">Post comment</button></div>
        </form>
        <div id="clist"><p class="muted">Loading comments…</p></div>
      </section>
    </div>
    <aside class="side-sticky">
      <section class="panel" style="margin:0"><h3>Field notes</h3><dl class="facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
        ${s.wikiUrl ? `<p style="margin:12px 0 0"><a href="${esc(s.wikiUrl)}" target="_blank" rel="noopener">Read more on Wikipedia ↗</a></p>` : ''}</section>
      <section class="panel" style="margin:0;text-align:center">
        <div style="font-size:2.2rem">🐢</div>
        <p><strong>${n ? `${fmt(n)} ${n === 1 ? 'person has' : 'people have'} matched with this turtle.` : 'Nobody has matched with this turtle yet.'}</strong></p>
        <a class="btn small" href="#/quiz">${isMine ? 'Retake the quiz' : 'Are you one? Take the quiz'}</a>
      </section>
      <section class="panel" style="margin:0"><h3>Similar shells</h3><div class="runners">${similar(s).map((x) => `<a class="runner" href="#/species/${x.id}"><span class="thumb">${photo(x, { size: 'thumb' })}</span><span><strong>${esc(x.common)}</strong><small>${esc(x.scientific)}</small></span></a>`).join('')}</div></section>
    </aside>
  </div>`;

  if (s.hasDetails) {
    fetch(`/data/details/${encodeURIComponent(id)}.json`).then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => { const box = $('#details'); if (box && location.hash.includes(id)) box.innerHTML = detailsHTML(s, d); })
      .catch(() => { const box = $('#details'); if (box) box.innerHTML = ''; });
  }

  const form = $('#cform');
  const list = $('#clist');
  const setCount = (k) => { $('#ccount').textContent = k; };
  form.body.oninput = () => { $('#ccounter').textContent = `${form.body.value.length} / 1000 · No account needed, totally anonymous`; };
  api(`/api/comments?species=${encodeURIComponent(id)}`).then(({ comments }) => {
    setCount(comments.length);
    list.innerHTML = comments.length ? comments.map((c) => commentHTML(c)).join('') : '<p class="muted" id="cempty">No comments yet. Be the first turtle to surface!</p>';
  }).catch(() => { list.innerHTML = '<p class="muted">Comments are unavailable right now.</p>'; setCount('–'); });

  form.onsubmit = async (e) => {
    e.preventDefault();
    const btn = form.querySelector('button[type=submit]');
    btn.disabled = true;
    try {
      const { comment } = await api('/api/comments', { method: 'POST', body: JSON.stringify({ species: id, name: form.name.value, body: form.body.value, website: form.website.value }) });
      if (comment) {
        $('#cempty')?.remove();
        list.insertAdjacentHTML('afterbegin', commentHTML(comment, true));
        setCount(Number($('#ccount').textContent || 0) + 1);
        STATS.comments[id] = (STATS.comments[id] || 0) + 1;
      }
      form.body.value = ''; form.body.oninput();
      toast('Comment posted. Thanks for sharing!');
    } catch (err) { toast(err.message); } finally { btn.disabled = false; }
  };
  list.onclick = async (e) => {
    const b = e.target.closest('.report');
    if (!b || !confirm('Report this comment as inappropriate?')) return;
    try { await api(`/api/comments/${b.dataset.id}/report`, { method: 'POST', body: '{}' }); b.textContent = 'Reported'; b.disabled = true; } catch (err) { toast(err.message); }
  };
}

// ───────────────────────── about ─────────────────────────
function viewAbout() {
  const alphaRows = TRAITS.map((t) => `<div class="trait-row"><span class="l">${TRAIT_LABELS[t][0]} ↔</span><div class="track"><div class="them" style="width:${Math.min(100, PARAMS.alpha[t] * 25)}%"></div></div><span>${TRAIT_LABELS[t][1]} · ×${PARAMS.alpha[t].toFixed(2)}</span></div>`).join('');
  main.innerHTML = `<div class="narrow prose" style="padding:48px 0">
    <h1>How Carapace works</h1>
    <p class="lead-text">Personality quizzes usually tally points by hand. Carapace uses a small decision model built on real turtle biology, and it keeps learning from the people who take it.</p>
    <h2>1. Every species has a shell-print</h2>
    <p>Each of the ${fmt(SPECIES.length)} species is scored from 0 to 10 on 14 traits taken from its real biology: how aquatic it is, how far it roams, its size, lifespan, boldness, sociability, diet, activity rhythm, adaptability, armour, oddness, energy, climate and age of lineage. It also gets a home region and a family group.</p>
    <h2>2. Your answers build your shell-print</h2>
    <p>Each answer option nudges a few traits toward a target value; “Snap. Instantly.” pushes boldness toward 10, for example. Your profile is the weighted average of those nudges. Confidence in each trait grows with how many questions touched it. Some questions also vote for regions (“Which landscape calls you?”) or for families (“Which shell feels like yours?”).</p>
    <h2>3. The model ranks every turtle</h2>
    <div class="formula">distance = Σ αₜ·cₜ·(youₜ − speciesₜ)² / Σ αₜ·cₜ<br>effective distance = distance × e<sup>−(γ·region-share + κ·family-share + β)</sup><br>match % = 100 − 10·√(effective distance)</div>
    <p>Here <code>cₜ</code> is how confident we are about your trait t, <code>αₜ</code> is how much that trait matters, and <code>β</code> is a small per-species correction. Your region and family answers can shrink a species’ distance by about a third at most, so they break ties between similar turtles but never outweigh a clearly closer one. The smallest effective distance wins. The match percentage comes from the same number, so a higher percentage always means a closer turtle. Your shell-mates are the next closest.</p>
    <h2>4. It learns from your feedback</h2>
    <p>On the result page you can rate the match and say “actually, I’m more of a…”. The server replays all feedback as pairwise ranking updates, the way a learning-to-rank model does: when someone says turtle B fits better than turtle A, the trait weights, affinities and biases shift so that B would outrank A for that profile. A pull back toward the starting values keeps a handful of votes from taking over. The model has trained on <strong>${fmt(PARAMS.trainedOn)}</strong> feedback submission${PARAMS.trainedOn === 1 ? '' : 's'} so far.</p>
    <h3>Current learned trait importance (αₜ)</h3>
    <div class="traits" style="margin:16px 0 24px">${alphaRows}</div>
    <p class="muted">Region weight γ = ${PARAMS.gamma.toFixed(2)} · family weight κ = ${PARAMS.kappa.toFixed(2)}</p>
    <h2>Privacy</h2>
    <p>No accounts and no tracking. Your quiz answers are stored anonymously to train the model. Comments carry only the nickname you choose. Your progress and last result stay in your own browser.</p>
    <p><a class="btn" href="#/quiz">Take the quiz →</a></p>
  </div>`;
}

function viewNotFound() {
  main.innerHTML = `<div class="narrow empty" style="padding:80px 0"><div class="big">🐢💨</div><h2>This turtle wandered off.</h2><p>We couldn’t find that page.</p><a class="btn" href="#/">Back to the beach</a></div>`;
}

// ───────────────────────── boot ─────────────────────────
async function boot() {
  main.innerHTML = '<div class="narrow thinking"><div class="egg"></div><p class="muted">Gathering turtles…</p></div>';
  const [species, params, stats] = await Promise.all([
    fetch('/data/species.json').then((r) => r.json()),
    api('/api/model').catch(() => null),
    api('/api/stats').catch(() => null),
  ]);
  SPECIES = species;
  BY_ID = new Map(SPECIES.map((s) => [s.id, s]));
  // Only trust the server's learned parameters if they were made for this version of model.js;
  // an older server (not yet restarted after an update) would otherwise skew every score.
  if (params?.alpha && params.version === PARAMS.version) PARAMS = params;
  else PARAMS.hub = calibrate(QUESTIONS, SPECIES); // offline fallback: same offsets the server uses
  if (stats) STATS = stats;
  window.addEventListener('hashchange', route);
  route();
}
boot().catch((e) => { main.innerHTML = `<div class="narrow empty"><h2>Something went wrong.</h2><p>${esc(e.message)}</p></div>`; });
