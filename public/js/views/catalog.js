// the field guide: search, arrange by family/taxonomy/habitat/diet, filters and sorting
// all filter state lives in the url so views can be shared and bookmarked

import { CATEGORIES, REGIONS, STATUS, THREATENED } from '../catalog.js';
import { FAMILIES, SUBORDERS, HABITATS, DIETS } from '../groups.js';
import { state, matchCount, commentCount } from '../state.js';
import { $, $$ } from '../lib/dom.js';
import { esc, fold, fmt } from '../lib/text.js';
import { photo, statusPill } from '../ui/media.js';

const groupList = (table) => () => Object.entries(table).map(([key, v]) => ({ key, ...v }));

// ways to arrange the guide: label, ordered groups and which group a species is in
const ARRANGE = {
  group: { label: 'Shell family', groups: groupList(CATEGORIES), of: (s) => s.category },
  taxonomy: { label: 'Taxonomy', groups: groupList(SUBORDERS), of: (s) => s.groups.suborder },
  habitat: { label: 'Habitat', groups: groupList(HABITATS), of: (s) => s.groups.habitat },
  diet: { label: 'Diet', groups: groupList(DIETS), of: (s) => s.groups.diet },
};

const DEFAULTS = { q: '', by: 'group', cat: 'all', status: 'all', sort: 'az' };
const STATUS_FILTERS = {
  all: () => true,
  living: (s) => !s.extinct,
  extinct: (s) => s.extinct,
  threatened: (s) => THREATENED.includes(s.status),
};
const byName = (a, b) => a.common.localeCompare(b.common);
const SORTERS = {
  az: byName,
  sci: (a, b) => a.scientific.localeCompare(b.scientific),
  popular: (a, b) => matchCount(b.id) - matchCount(a.id) || byName(a, b),
  comments: (a, b) => commentCount(b.id) - commentCount(a.id) || byName(a, b),
  size: (a, b) => b.traits.size - a.traits.size || byName(a, b),
};
const FAMILY_ORDER = Object.keys(FAMILIES);
const SEARCH_DEBOUNCE = 120;

const filters = { ...DEFAULTS };

// everything a search can hit, folded once per species and cached
const haystacks = new WeakMap();
function searchText(s) {
  if (!haystacks.has(s)) {
    const g = s.groups;
    haystacks.set(s, fold([s.common, s.scientific, s.family, FAMILIES[s.family]?.[0], SUBORDERS[g.suborder].name, SUBORDERS[g.suborder].sci,
      HABITATS[g.habitat].name, DIETS[g.diet].name, s.range, s.habitat, s.diet, s.tagline, CATEGORIES[s.category].name,
      REGIONS[s.region], STATUS[s.status], s.extinct ? 'extinct fossil prehistoric' : 'living'].join(' ')));
  }
  return haystacks.get(s);
}

// wrap the first hit of each token in <mark>, matching on folded text so accents dont matter
function highlight(text, tokens) {
  const folded = fold(text);
  const ranges = tokens.filter((t) => t.length >= 2)
    .map((t) => [folded.indexOf(t), t.length])
    .filter(([start]) => start >= 0)
    .sort((a, b) => a[0] - b[0]);
  let out = '', pos = 0;
  for (const [start, len] of ranges) {
    if (start < pos) continue; // overlaps an earlier mark
    out += `${esc(text.slice(pos, start))}<mark>${esc(text.slice(start, start + len))}</mark>`;
    pos = start + len;
  }
  return out + esc(text.slice(pos));
}

function filterSpecies() {
  const tokens = fold(filters.q).split(/\s+/).filter(Boolean);
  const arrange = ARRANGE[filters.by];
  const statusOk = STATUS_FILTERS[filters.status] || STATUS_FILTERS.all;
  const list = state.species.filter((s) => tokens.every((t) => searchText(s).includes(t))
    && (filters.cat === 'all' || arrange.of(s) === filters.cat)
    && statusOk(s));
  list.sort(SORTERS[filters.sort] || SORTERS.az);
  return { list, tokens };
}

function card(s, tokens) {
  return `<a class="card" href="#/species/${s.id}">
    <div class="img">${photo(s)}${statusPill(s)}</div>
    <div class="meta"><h3>${highlight(s.common, tokens)}</h3><span class="sci">${highlight(s.scientific, tokens)}</span>
    <div class="foot"><span title="People matched">🐢 ${fmt(matchCount(s.id))}</span><span title="Comments">💬 ${fmt(commentCount(s.id))}</span><span>${esc(REGIONS[s.region])}</span></div></div></a>`;
}

const grid = (items, tokens) => `<div class="grid">${items.map((s) => card(s, tokens)).join('')}</div>`;

// taxonomy view nests species by family, in the table order of groups.js
function familyBlocks(items, tokens) {
  const rank = (f) => (FAMILY_ORDER.indexOf(f) + 1) || 999;
  const families = [...new Set(items.map((s) => s.family))].sort((a, b) => rank(a) - rank(b));
  return families.map((f) => {
    const members = items.filter((s) => s.family === f);
    return `<div class="fam-block"><h3 class="fam-head">${esc(FAMILIES[f]?.[0] || f)} <i>${esc(f)}</i><span class="pill">${members.length}</span></h3>${grid(members, tokens)}</div>`;
  }).join('');
}

function renderResults() {
  const box = $('#catalog-results');
  if (!box) return;
  const { list, tokens } = filterSpecies();
  $('#result-count').textContent = `${list.length} of ${state.species.length} species${filters.q ? ` matching “${filters.q}”` : ''}`;
  if (!list.length) {
    box.innerHTML = '<div class="empty"><h3>No turtles under that rock.</h3><p>Try a common name, a scientific name, a family, or a place like “Amazon” or “Madagascar”.</p></div>';
    return;
  }
  const arrange = ARRANGE[filters.by];
  box.innerHTML = arrange.groups()
    .filter((g) => filters.cat === 'all' || g.key === filters.cat)
    .map((g) => {
      const items = list.filter((s) => arrange.of(s) === g.key);
      if (!items.length) return '';
      const body = filters.by === 'taxonomy' ? familyBlocks(items, tokens) : grid(items, tokens);
      return `<section class="cat-section" id="cat-${g.key}"><header><h2>${esc(g.name)}${g.sci ? ` <i class="sub-sci">${esc(g.sci)}</i>` : ''}</h2><span class="pill">${items.length}</span><p>${esc(g.blurb)}</p></header>
      ${body}</section>`;
    }).join('');
}

function syncHash() {
  const p = new URLSearchParams();
  for (const [k, def] of Object.entries(DEFAULTS)) if (filters[k] !== def) p.set(k, filters[k]);
  const qs = p.toString();
  history.replaceState(null, '', `#/catalog${qs ? `?${qs}` : ''}`);
}

const refresh = () => { syncHash(); renderResults(); };

function readFilters(params) {
  const by = ARRANGE[params.get('by')] ? params.get('by') : DEFAULTS.by;
  const cat = ARRANGE[by].groups().some((g) => g.key === params.get('cat')) ? params.get('cat') : DEFAULTS.cat;
  Object.assign(filters, {
    q: params.get('q') || DEFAULTS.q,
    by,
    cat,
    status: params.get('status') || DEFAULTS.status,
    sort: params.get('sort') || DEFAULTS.sort,
  });
}

function renderChips() {
  const arrange = ARRANGE[filters.by];
  const chip = (key, label, n) => `<button class="chip${filters.cat === key ? ' on' : ''}" data-cat="${key}">${label}<span class="n">${n}</span></button>`;
  $('#group-chips').innerHTML = chip('all', 'All', state.species.length)
    + arrange.groups().map((g) => chip(g.key, esc(g.name), state.species.filter((s) => arrange.of(s) === g.key).length)).join('');
  $$('#group-chips .chip').forEach((b) => {
    b.onclick = () => {
      filters.cat = b.dataset.cat;
      $$('#group-chips .chip').forEach((x) => x.classList.toggle('on', x === b));
      refresh();
    };
  });
}

export function viewCatalog(main, params) {
  readFilters(params);
  const living = state.species.filter((s) => !s.extinct).length;
  const arrangeButtons = Object.entries(ARRANGE)
    .map(([k, a]) => `<button class="seg${filters.by === k ? ' on' : ''}" data-by="${k}" aria-pressed="${filters.by === k}">${a.label}</button>`)
    .join('');

  main.innerHTML = `
  <section class="catalog-head"><div class="wrap">
    <h1>The Field Guide</h1>
    <p>Every turtle we know of: ${fmt(living)} living species and ${fmt(state.species.length - living)} that have vanished, from Triassic pioneers to tortoises lost in living memory. Tap any shell to read its story and leave a note.</p>
  </div></section>
  <div class="wrap">
    <div class="toolbar">
      <div class="search"><span class="mag">🔎</span><input id="q" type="search" placeholder="Search by name, scientific name, family, place…" value="${esc(filters.q)}" autocomplete="off" aria-label="Search species"></div>
      <div class="arrange" role="group" aria-label="Arrange species by">
        <span class="arrange-label">Arrange by</span>
        ${arrangeButtons}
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

  $('#status').value = filters.status;
  $('#sort').value = filters.sort;
  let timer;
  $('#q').oninput = (e) => {
    clearTimeout(timer);
    timer = setTimeout(() => { filters.q = e.target.value.trim(); refresh(); }, SEARCH_DEBOUNCE);
  };
  $$('.arrange .seg').forEach((b) => {
    b.onclick = () => {
      if (filters.by === b.dataset.by) return;
      filters.by = b.dataset.by;
      filters.cat = 'all';
      $$('.arrange .seg').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
      renderChips();
      refresh();
    };
  });
  $('#status').onchange = (e) => { filters.status = e.target.value; refresh(); };
  $('#sort').onchange = (e) => { filters.sort = e.target.value; refresh(); };
  renderChips();
  renderResults();
  if (filters.q) $('#q').focus();
}
