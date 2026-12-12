// result page: the turtle, why it fits, shell-mates, trait chart and the feedback form

import { QUESTIONS, QUESTION_COUNT } from '../questions.js';
import { buildProfile, rankSpecies, matchPercent, sharedTraits } from '../model.js';
import { CATEGORIES } from '../catalog.js';
import { state, matchCount } from '../state.js';
import { decodeAnswers } from '../answers.js';
import { store, KEYS } from '../lib/store.js';
import { postJson } from '../lib/api.js';
import { $, $$, toast } from '../lib/dom.js';
import { esc, fmt, article } from '../lib/text.js';
import { photo } from '../ui/media.js';
import { traitBars, rankedRow, strengthsList } from '../ui/components.js';
import { resultSheet } from '../ui/result-sheet.js';

const RUNNER_COUNT = 5;
const IMAGE_WAIT = 4000; // ms to wait for lazy photos before printing
const THANKS = '<h3>Thanks for helping the model learn!</h3><p class="muted">Your feedback has been added to the training set.</p>';

function rarityNote(s) {
  const n = matchCount(s.id);
  const { total } = state.stats;
  if (!n) return `You’re the first person to get the ${esc(s.common)}. Rare shell!`;
  const share = Math.max(0.1, (n / total) * 100);
  return `${share < 1 ? 'Fewer than 1%' : `${share.toFixed(0)}%`} of the ${fmt(total)} people who took the quiz got the ${esc(s.common)} too.`;
}

function feedbackForm(runners) {
  const stars = [1, 2, 3, 4, 5].map((n) => `<button data-n="${n}" aria-label="${n} out of 5">🐢</button>`).join('');
  const chips = runners.map((r) => `<button class="chip" data-id="${r.species.id}">${esc(r.species.common)}</button>`).join('');
  const options = state.species.map((x) => `<option value="${esc(x.common)} (${esc(x.scientific)})">`).join('');
  return `
      <h3>Does this shell fit?</h3>
      <p class="muted">Every rating re-trains the decision model, so future quiz-takers get better matches.</p>
      <div class="stars" role="radiogroup" aria-label="How well does this result fit you?">${stars}</div>
      <div id="fb-more" hidden>
        <p><strong>Feel more like one of these?</strong> <span class="muted">(optional)</span></p>
        <div class="chooser">${chips}</div>
        <div class="search" style="max-width:420px"><span class="mag">🔎</span><input id="fb-search" list="fb-list" placeholder="…or search any species"></div>
        <datalist id="fb-list">${options}</datalist>
        <div style="margin-top:16px"><button class="btn small" id="fb-send">Send feedback</button></div>
      </div>`;
}

function bindFeedback(predictedId, resultId) {
  let rating = 0, chosen = null;
  const chips = () => $$('.chooser .chip');
  $$('.stars button').forEach((b) => {
    b.onclick = () => {
      rating = Number(b.dataset.n);
      $$('.stars button').forEach((x) => x.classList.toggle('on', Number(x.dataset.n) <= rating));
      $('#fb-more').hidden = false;
    };
  });
  chips().forEach((c) => {
    c.onclick = () => {
      chosen = c.classList.contains('on') ? null : c.dataset.id;
      chips().forEach((x) => x.classList.toggle('on', x.dataset.id === chosen));
      $('#fb-search').value = '';
    };
  });
  $('#fb-search').oninput = (e) => {
    const sci = e.target.value.match(/\(([^)]+)\)\s*$/)?.[1];
    const hit = sci && state.species.find((x) => x.scientific === sci);
    if (hit) {
      chosen = hit.id;
      chips().forEach((x) => x.classList.remove('on'));
    }
  };
  $('#fb-send').onclick = async () => {
    if (!rating) return toast('Pick a rating first.');
    try {
      await postJson(`/api/results/${resultId}/feedback`, { rating, chosen: chosen !== predictedId ? chosen : null });
      store.set(KEYS.feedback, { ...store.get(KEYS.feedback, {}), [resultId]: true });
      $('#feedback').innerHTML = '<h3>Thanks for helping the model learn!</h3><p class="muted">Your feedback has been added to the training set and the model is re-training now.</p>';
      state.stats.feedback++;
    } catch (err) {
      toast(err.message);
    }
  };
}

// the link to reopen a result, without the result id (thats only for the takers own feedback)
const shareUrl = () => location.href.replace(/&r=\d+/, '');

// print only shows the photos that have loaded
async function loadAllImages(root) {
  const pending = [...root.querySelectorAll('img')].filter((img) => {
    img.loading = 'eager';
    return !img.complete;
  });
  const settled = (img) => new Promise((done) => {
    img.addEventListener('load', done, { once: true });
    img.addEventListener('error', done, { once: true });
  });
  await Promise.race([Promise.all(pending.map(settled)), new Promise((done) => setTimeout(done, IMAGE_WAIT))]);
}

// opens the print dialog, which prints only the result sheet (ui/result-sheet.js) and where
// every browser offers save as pdf. the title becomes the suggested file name
async function saveAsPdf(s) {
  await loadAllImages($('.sheet'));
  const title = document.title;
  document.title = `Carapace - ${s.common}`;
  window.addEventListener('afterprint', () => { document.title = title; }, { once: true });
  window.print();
}

export function viewResult(main, id, params) {
  const s = state.byId.get(id);
  const answers = decodeAnswers(params.get('a'));
  const resultId = params.get('r');
  const profile = answers ? buildProfile(QUESTIONS, answers) : null;
  const ranked = profile ? rankSpecies(profile, state.species, state.params) : [];
  const me = ranked.find((r) => r.species.id === id);
  const runners = ranked.filter((r) => r.species.id !== id).slice(0, RUNNER_COUNT);
  const why = profile ? sharedTraits(profile, s, 3) : [];
  const feedbackDone = store.get(KEYS.feedback, {})[resultId];
  document.title = `I’m ${article(s.common)} ${s.common}! · Carapace`;

  const feedbackPanel = resultId
    ? `<section class="panel feedback" id="feedback">${feedbackDone ? THANKS : feedbackForm(runners)}</section>`
    : '';
  const details = profile ? `<section class="panel">
        <h3>Your shell-mates</h3>
        <p class="muted">Your next-closest turtles.</p>
        <div class="runners wide">${runners.map(rankedRow).join('')}</div>
      </section>
    <section class="panel">
      <h3>Your shell-print vs. the ${esc(s.common)}</h3>
      ${traitBars(s, profile)}
    </section>
    ${feedbackPanel}` : `
    <section class="panel" style="text-align:center"><h3>Which turtle are <em>you</em>?</h3><p class="muted">Take the ${QUESTION_COUNT}-question quiz and find out.</p><a class="btn" href="#/quiz">Start the quiz →</a></section>`;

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
        ${strengthsList(s)}
        <p class="growth"><strong>Watch your shell:</strong> ${esc(s.growth)}</p>
        ${why.length ? `<div class="in-common"><span>What you have in common</span>${why.map((w) => `<span class="pill">${esc(w.label)}</span>`).join('')}</div>` : ''}
        <p class="muted" style="margin-top:16px"><strong>Fun fact:</strong> ${esc(s.funFact)}</p>
        ${profile ? `<p class="muted small-note">${rarityNote(s)}</p>` : ''}
        <div class="result-actions">
          <a class="btn" href="#/species/${s.id}">Read all about your turtle →</a>
          <button class="btn secondary" id="share">Copy share link</button>
          <button class="btn secondary" id="save-pdf">Save as PDF</button>
          <a class="btn ghost" href="#/quiz" id="retake">Retake quiz</a>
        </div>
      </div>
    </article>
    ${details}
  </div>
  ${resultSheet({ s, me, runners, why, profile, shareUrl: shareUrl() })}`;

  $('#share').onclick = async () => {
    const url = shareUrl();
    try {
      await navigator.clipboard.writeText(url);
      toast('Link copied. Go share your shell!');
    } catch {
      prompt('Copy this link:', url);
    }
  };
  $('#save-pdf').onclick = () => saveAsPdf(s);
  $('#retake').onclick = () => store.del(KEYS.quiz);
  if (profile && resultId && !feedbackDone) bindFeedback(id, resultId);
}
