// the quiz: chapter cards, one question per screen, progress saved in localStorage

import { QUESTIONS, CHAPTERS } from '../questions.js';
import { buildProfile, rankSpecies } from '../model.js';
import { state as app, countResult } from '../state.js';
import { optionOrder } from '../option-order.js';
import { encodeAnswers, resultHref } from '../answers.js';
import { store, KEYS } from '../lib/store.js';
import { postJson } from '../lib/api.js';
import { $, $$, toast, wait } from '../lib/dom.js';
import { esc, fmt } from '../lib/text.js';
import { hatchlingArt } from '../ui/art.js';

const TOTAL = QUESTIONS.length;
const CHAPTER_ICONS = ['🥚', '🏝️', '🛡️', '🌿', '🫂', '🧭', '🦴'];
const ADVANCE_DELAY = 260; // ms the picked option pops before the next question
const HATCH_DELAY = 1600; // ms of egg animation before the result, its part of the fun

const chapterIndex = (id) => CHAPTERS.findIndex((c) => c.id === id);
const freshQuiz = () => ({ answers: Array(TOTAL).fill(null), i: 0, intro: true });

function loadQuiz() {
  const saved = store.get(KEYS.quiz);
  return saved && Array.isArray(saved.answers) && saved.answers.length === TOTAL ? saved : freshQuiz();
}

function progressBar(quiz) {
  const done = quiz.answers.filter((a) => a != null).length;
  const pos = 4 + (quiz.i / TOTAL) * 80; // % along the beach, nest at 4%, sea at 84%
  const current = chapterIndex(QUESTIONS[Math.min(quiz.i, TOTAL - 1)].chapter);
  const dots = CHAPTERS.map((_, k) => `<span class="${k < current ? 'done' : k === current ? 'now' : ''}"></span>`).join('');
  return `
      <div class="beach" role="progressbar" aria-valuemin="0" aria-valuemax="${TOTAL}" aria-valuenow="${done}" aria-label="Quiz progress">
        <span class="nest">🥚</span>
        <div class="tracks" style="width:${pos - 4}%"></div>
        <div class="hatchling" style="left:${pos + 2}%">${hatchlingArt()}</div>
      </div>
      <div class="progress-meta">
        <span>Question ${Math.min(quiz.i + 1, TOTAL)} of ${TOTAL}</span>
        <span class="chapter-dots" aria-hidden="true">${dots}</span>
        <span>${Math.round((done / TOTAL) * 100)}% to the sea</span>
      </div>`;
}

const backButton = (quiz) => (quiz.i > 0 ? '<button class="btn ghost" id="back">← Back</button>' : '<span></span>');

function chapterCard(quiz, ci) {
  const ch = CHAPTERS[ci];
  return `<div class="narrow quiz-shell">${progressBar(quiz)}
        <div class="qcard chapter-card slide-in">
          <div class="big">${CHAPTER_ICONS[ci]}</div>
          <span class="eyebrow">Chapter ${ci + 1} of ${CHAPTERS.length}</span>
          <h2>${esc(ch.title)}</h2>
          <p class="muted" style="max-width:44ch;margin:0 auto 24px">${esc(ch.subtitle)}</p>
          <button class="btn" id="go">${ci === 0 ? 'Crack the egg' : 'Keep paddling'} →</button>
        </div>
        <div class="quiz-nav">${backButton(quiz)}<button class="btn ghost" id="restart">Start over</button></div>
      </div>`;
}

function questionCard(quiz, q, ci) {
  const chosen = quiz.answers[quiz.i];
  const options = optionOrder(q).map((k, pos) => {
    const o = q.options[k];
    return `<button class="option${chosen === k ? ' selected' : ''}" role="radio" aria-checked="${chosen === k}" data-k="${k}">
            <span class="ico" aria-hidden="true">${o.icon}</span><span>${esc(o.label)}</span><span class="key" aria-hidden="true">${pos + 1}</span></button>`;
  }).join('');
  const next = chosen != null && quiz.i < TOTAL - 1 ? '<button class="btn ghost" id="next">Next →</button>' : '';
  return `<div class="narrow quiz-shell">${progressBar(quiz)}
      <div class="qcard slide-in" aria-live="polite">
        <div class="eyebrow">${CHAPTER_ICONS[ci]} ${esc(CHAPTERS[ci].title)}</div>
        <h2 id="qtext">${esc(q.text)}</h2>
        <div class="options" role="radiogroup" aria-labelledby="qtext">${options}</div>
      </div>
      <div class="quiz-nav">
        ${backButton(quiz)}
        <span>${next}<button class="btn ghost" id="restart">Start over</button></span>
      </div>
    </div>`;
}

export function viewQuiz(main) {
  const quiz = loadQuiz();
  let busy = false;
  const save = () => store.set(KEYS.quiz, quiz);
  const update = (patch) => { Object.assign(quiz, patch); save(); render(); };

  function render() {
    const q = QUESTIONS[quiz.i];
    const ci = chapterIndex(q.chapter);
    const firstOfChapter = quiz.i === 0 || QUESTIONS[quiz.i - 1].chapter !== q.chapter;
    if (firstOfChapter && quiz.intro) {
      main.innerHTML = chapterCard(quiz, ci);
      $('#go').onclick = () => update({ intro: false });
      $('#go').focus();
    } else {
      main.innerHTML = questionCard(quiz, q, ci);
      $$('.option').forEach((b) => { b.onclick = () => choose(Number(b.dataset.k)); });
    }
    bindNav();
  }

  function bindNav() {
    const back = $('#back');
    if (back) back.onclick = goBack;
    const next = $('#next');
    if (next) next.onclick = () => update({ i: quiz.i + 1, intro: true });
    $('#restart').onclick = () => {
      if (confirm('Start the quiz over from the very first question?')) update(freshQuiz());
    };
  }

  function goBack() {
    if (quiz.i === 0 && !quiz.intro) return update({ intro: true });
    if (quiz.i > 0) update({ i: quiz.i - 1, intro: false });
  }

  function choose(k) {
    if (busy) return;
    busy = true;
    quiz.answers[quiz.i] = k;
    save();
    $$('.option').forEach((b) => b.classList.remove('selected'));
    $(`.option[data-k="${k}"]`)?.classList.add('selected', 'pop');
    setTimeout(() => {
      busy = false;
      if (quiz.i === TOTAL - 1) finish();
      else update({ i: quiz.i + 1, intro: true });
    }, ADVANCE_DELAY);
  }

  async function finish() {
    const missing = quiz.answers.findIndex((a) => a == null);
    if (missing >= 0) {
      toast('One question was skipped — answer it to hatch your result.');
      return update({ i: missing, intro: false });
    }
    main.innerHTML = `<div class="narrow thinking"><div class="egg"></div><h2>Your egg is hatching…</h2><p class="muted">Comparing your shell-print with ${fmt(app.species.length)} species.</p></div>`;
    const { answers } = quiz;
    const top = rankSpecies(buildProfile(QUESTIONS, answers), app.species, app.params)[0].species;
    const [logged] = await Promise.all([
      postJson('/api/results', { answers }).catch(() => null), // offline is fine, just no feedback form
      wait(HATCH_DELAY),
    ]);
    const resultId = logged?.resultId ?? null;
    const encoded = encodeAnswers(answers);
    store.set(KEYS.last, { speciesId: top.id, a: encoded, resultId, at: Date.now() });
    store.del(KEYS.quiz);
    countResult(top.id);
    location.hash = resultHref(top.id, encoded, resultId);
  }

  // number keys pick by on screen position, left/backspace go back, enter starts a chapter
  document.onkeydown = (e) => {
    if (e.target.matches?.('input, textarea')) return;
    const n = Number(e.key);
    const options = $$('.option');
    if (n >= 1 && n <= options.length) {
      e.preventDefault();
      choose(Number(options[n - 1].dataset.k));
    } else if ((e.key === 'ArrowLeft' || e.key === 'Backspace') && $('#back')) {
      e.preventDefault();
      goBack();
    } else if (e.key === 'Enter' && $('#go')) {
      e.preventDefault();
      $('#go').click();
    }
  };

  render();
}
