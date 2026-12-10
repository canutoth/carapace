// species page: hero, field notes, lazy loaded details, persona, shell-print and comments

import { QUESTIONS } from '../questions.js';
import { TRAITS, buildProfile } from '../model.js';
import { CATEGORIES, REGIONS, STATUS } from '../catalog.js';
import { FAMILIES, SUBORDERS, HABITATS, DIETS } from '../groups.js';
import { state, matchCount, countComment } from '../state.js';
import { decodeAnswers } from '../answers.js';
import { store, KEYS } from '../lib/store.js';
import { api, postJson } from '../lib/api.js';
import { $, toast } from '../lib/dom.js';
import { esc, fmt, article, plural, timeAgo, sizeWithoutWeight } from '../lib/text.js';
import { hashString } from '../lib/rng.js';
import { photo, credit, statusPill } from '../ui/media.js';
import { foodIcon, habIcon } from '../ui/icons.js';
import { traitBars, speciesRow, strengthsList } from '../ui/components.js';

const COMMENT_MAX = 1000;
const SIMILAR_COUNT = 4;
const OTHER_FAMILY_PENALTY = 25; // "similar shells" prefers the same family unless traits are way closer

// a turtle on the comments own colour. the hue is picked once when its posted and stored server side
function avatar(c) {
  const hue = Number.isInteger(c.hue) ? c.hue : hashString(String(c.id)) % 360; // fallback for comments from an older server
  return `<span class="av" aria-hidden="true" style="background:hsl(${hue} 60% 85%)">🐢</span>`;
}

const commentHTML = (c, isNew = false) => `<div class="comment${isNew ? ' new' : ''}" data-id="${c.id}">${avatar(c)}<div style="flex:1;min-width:0"><span class="who">${esc(c.name)}</span><span class="when">${timeAgo(c.created_at)}</span><p>${esc(c.body)}</p></div><button class="report" data-id="${c.id}" title="Report this comment">Report</button></div>`;

function similar(s, n = SIMILAR_COUNT) {
  const distance = (x) => TRAITS.reduce((acc, t) => acc + (x.traits[t] - s.traits[t]) ** 2, 0) + (x.category === s.category ? 0 : OTHER_FAMILY_PENALTY);
  return state.species.filter((x) => x.id !== s.id)
    .map((x) => ({ x, d: distance(x) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, n)
    .map((r) => r.x);
}

// section titles change for extinct and fossil species
function sectionTitles(status) {
  if (status === 'FOSSIL') return { cons: 'Discovery & significance', threats: 'Challenges it faced', repro: 'Life cycle (what we know)' };
  if (status === 'EX') return { cons: 'How it was lost', threats: 'Why it vanished', repro: 'Nesting & life cycle' };
  return { cons: 'Conservation', threats: 'Threats', repro: 'Nesting & life cycle' };
}

const tiles = (items, icon) => `<div class="tiles">${items.map((x) => `<span class="tile"><span>${icon(x)}</span>${esc(x)}</span>`).join('')}</div>`;
const prose = (title, text, cls = '') => `<section class="panel prose-panel${cls}"><h3>${title}</h3><p>${esc(text)}</p></section>`;

function detailsHTML(s, d) {
  const stats = [['📏', 'Size', sizeWithoutWeight(s.size)], ['⚖️', 'Weight', d.weight], ['⏳', 'Lifespan', s.lifespan],
    ['🐢', 'Population', d.population], ['🥚', 'Clutch', d.clutch], ['📍', 'Range', s.range]];
  const titles = sectionTitles(s.status);
  return `
    <section class="panel stats-panel"><h3>At a glance</h3>
      <div class="stats">${stats.map(([i, k, v]) => `<div class="stat"><span class="i">${i}</span><span class="k">${k}</span><span class="v">${esc(v)}</span></div>`).join('')}</div>
    </section>
    ${prose('Appearance', d.appearance)}
    <div class="two-col">
      <section class="panel"><h3>What it eats</h3>${tiles(d.dietItems, foodIcon)}</section>
      <section class="panel"><h3>Where it lives</h3>${tiles(d.habitats, habIcon)}</section>
    </div>
    ${prose('Behaviour', d.behavior)}
    ${prose(titles.repro, d.reproduction)}
    ${d.threats.length ? `<section class="panel"><h3>${titles.threats}</h3><ul class="threats">${d.threats.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></section>` : ''}
    ${prose(`${titles.cons} ${s.extinct ? '' : statusPill(s)}`, d.conservation, ` cons cons-${s.status}`)}`;
}

function fieldNotes(s) {
  const facts = [['Range', s.range], ['Habitat', s.habitat], ['Size', s.size], ['Diet', s.diet], ['Lifespan', s.lifespan],
    ['Family', `${s.family} (${FAMILIES[s.family]?.[0] || 'family'})`], ['Suborder', SUBORDERS[s.groups.suborder].name],
    ['Region', REGIONS[s.region]], ['Status', STATUS[s.status]]];
  if (s.era) facts.unshift(['Lived', s.era]);
  return `<dl class="facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
}

function loadDetails(s) {
  if (!s.hasDetails) return;
  const box = () => $('#details');
  fetch(`/data/details/${encodeURIComponent(s.id)}.json`)
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status))))
    .then((d) => { if (box() && location.hash.includes(s.id)) box().innerHTML = detailsHTML(s, d); })
    .catch(() => { if (box()) box().innerHTML = ''; });
}

function bindComments(id) {
  const form = $('#cform');
  const list = $('#clist');
  const counter = $('#ccount');
  const updateLength = () => { $('#ccounter').textContent = `${form.body.value.length} / ${COMMENT_MAX} · No account needed, totally anonymous`; };
  form.body.oninput = updateLength;

  api(`/api/comments?species=${encodeURIComponent(id)}`).then(({ comments }) => {
    counter.textContent = comments.length;
    list.innerHTML = comments.length ? comments.map((c) => commentHTML(c)).join('') : '<p class="muted" id="cempty">No comments yet. Be the first turtle to surface!</p>';
  }).catch(() => {
    list.innerHTML = '<p class="muted">Comments are unavailable right now.</p>';
    counter.textContent = '–';
  });

  form.onsubmit = async (e) => {
    e.preventDefault();
    const btn = form.querySelector('button[type=submit]');
    btn.disabled = true;
    try {
      const { comment } = await postJson('/api/comments', { species: id, name: form.name.value, body: form.body.value, website: form.website.value });
      if (comment) { // honeypot hits get a 201 without a comment
        $('#cempty')?.remove();
        list.insertAdjacentHTML('afterbegin', commentHTML(comment, true));
        counter.textContent = Number(counter.textContent || 0) + 1;
        countComment(id);
      }
      form.body.value = '';
      updateLength();
      toast('Comment posted. Thanks for sharing!');
    } catch (err) {
      toast(err.message);
    } finally {
      btn.disabled = false;
    }
  };

  list.onclick = async (e) => {
    const b = e.target.closest('.report');
    if (!b || !confirm('Report this comment as inappropriate?')) return;
    try {
      await postJson(`/api/comments/${b.dataset.id}/report`);
      b.textContent = 'Reported';
      b.disabled = true;
    } catch (err) {
      toast(err.message);
    }
  };
}

export function viewSpecies(main, id) {
  const s = state.byId.get(id);
  document.title = `${s.common} (${s.scientific}) · Carapace`;
  const last = store.get(KEYS.last);
  const lastAnswers = last && decodeAnswers(last.a);
  const myProfile = lastAnswers ? buildProfile(QUESTIONS, lastAnswers) : null;
  const isMine = last?.speciesId === id;
  const n = matchCount(id);
  const category = esc(CATEGORIES[s.category].name);

  main.innerHTML = `
  <section class="sp-hero">
    <div class="bg">${photo(s, { size: 'large', related: true })}</div>
    ${credit(s)}
    <div class="wrap">
      <div class="crumbs"><a href="#/catalog">Field guide</a> › <a href="#/catalog?cat=${s.category}">${category}</a></div>
      <h1>${esc(s.common)}</h1>
      <div class="sci">${esc(s.scientific)}</div>
      <div class="pills">${statusPill(s)}<span class="pill">${category}</span><span class="pill">📍 ${esc(REGIONS[s.region])}</span><a class="pill" href="#/catalog?by=habitat&cat=${s.groups.habitat}">${esc(HABITATS[s.groups.habitat].name)}</a><a class="pill" href="#/catalog?by=diet&cat=${s.groups.diet}">${esc(DIETS[s.groups.diet].name)}</a>${isMine ? '<span class="pill" style="background:#d9a441">⭐ Your turtle</span>' : ''}</div>
    </div>
  </section>
  <div class="wrap sp-layout">
    <div>
      <p class="lead-text">${esc(s.description)}</p>
      <div class="funfact"><span class="ico">💡</span><div><strong>Shell-shocking fact:</strong> ${esc(s.funFact)}</div></div>
      <div id="details">${s.hasDetails ? '<p class="muted">Loading field notes…</p>' : ''}</div>

      <section class="persona">
        <h3>If you’re ${article(s.common)} ${esc(s.common)}…</h3>
        <div class="tagline">${esc(s.tagline)}</div>
        <p>${esc(s.personality)}</p>
        ${strengthsList(s)}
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
          <textarea name="body" maxlength="${COMMENT_MAX}" required placeholder="Share a sighting, a fact, or why this is your turtle…" aria-label="Comment"></textarea>
          <div class="hp" aria-hidden="true"><label>Website <input name="website" tabindex="-1"></label></div>
          <div class="row"><span class="count" id="ccounter">0 / ${COMMENT_MAX} · No account needed, totally anonymous</span><button class="btn small" type="submit">Post comment</button></div>
        </form>
        <div id="clist"><p class="muted">Loading comments…</p></div>
      </section>
    </div>
    <aside class="side-sticky">
      <section class="panel" style="margin:0"><h3>Field notes</h3>${fieldNotes(s)}
        ${s.wikiUrl ? `<p style="margin:12px 0 0"><a href="${esc(s.wikiUrl)}" target="_blank" rel="noopener">Read more on Wikipedia ↗</a></p>` : ''}</section>
      <section class="panel" style="margin:0;text-align:center">
        <div style="font-size:2.2rem">🐢</div>
        <p><strong>${n ? `${fmt(n)} ${plural(n, 'person has', 'people have')} matched with this turtle.` : 'Nobody has matched with this turtle yet.'}</strong></p>
        <a class="btn small" href="#/quiz">${isMine ? 'Retake the quiz' : 'Are you one? Take the quiz'}</a>
      </section>
      <section class="panel" style="margin:0"><h3>Similar shells</h3><div class="runners">${similar(s).map((x) => speciesRow(x, { subtitle: x.scientific })).join('')}</div></section>
    </aside>
  </div>`;

  loadDetails(s);
  bindComments(id);
}
