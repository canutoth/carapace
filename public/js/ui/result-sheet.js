// the a4 sheet a result prints as (save as pdf). hidden on screen, the only thing printed on a
// result page (style.css "result sheet"). built from the same data as the page, laid out in mm

import { CATEGORIES } from '../catalog.js';
import { matchPercent } from '../model.js';
import { esc } from '../lib/text.js';
import { photo, credit } from './media.js';
import { traitBars, strengthsList } from './components.js';

const MATES = 3;

// photos on the page load lazily, but the sheet is display:none until printing so it has to ask now
const eager = (html) => html.replace('loading="lazy"', 'loading="eager"');

const mate = (row) => `<div class="sheet-mate">
    <span class="thumb">${eager(photo(row.species, { size: 'thumb' }))}</span>
    <span><strong>${esc(row.species.common)}</strong><small>${esc(row.species.scientific)}</small></span>
    <span class="pct">${matchPercent(row)}%</span>
  </div>`;

export function resultSheet({ s, me, runners, why, profile, shareUrl }) {
  const date = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const sci = [esc(s.scientific), esc(CATEGORIES[s.category].name), s.extinct ? esc(s.era) : ''].filter(Boolean).join(' · ');
  const site = `${location.host}${location.pathname === '/' ? '' : location.pathname}`;

  return `<div class="sheet" aria-hidden="true">
    <header class="sheet-head">
      <div class="sheet-brand"><img src="/img/favicon.svg" alt="" width="22" height="22"><span>Carapace</span><time>${date}</time></div>
      <div class="sheet-title">
        <div class="eyebrow">${profile ? 'My inner turtle is…' : 'An inner turtle'}</div>
        <h1>The ${esc(s.common)}</h1>
        <div class="sci">${sci}</div>
        <div class="sheet-tagline">${esc(s.tagline)}</div>
      </div>
      <div class="sheet-photo">${eager(photo(s, { size: 'large' }))}${me ? `<div class="sheet-badge"><b>${matchPercent(me)}%</b>match</div>` : ''}</div>
    </header>

    <section class="sheet-body">
      <p class="sheet-personality">${esc(s.personality)}</p>
      ${strengthsList(s)}
      <div class="sheet-cols">
        <div class="sheet-side">
          <div class="sheet-box growth-box"><h3>Watch your shell</h3><p>${esc(s.growth)}</p></div>
          ${why.length ? `<div class="sheet-box"><h3>What we have in common</h3><div class="sheet-pills">${why.map((w) => `<span>${esc(w.label)}</span>`).join('')}</div></div>` : ''}
          <div class="sheet-box fact-box"><h3>Fun fact</h3><p>${esc(s.funFact)}</p></div>
        </div>
        <div class="sheet-print"><h3>${profile ? 'Shell-print: me vs. my turtle' : 'Shell-print'}</h3>${traitBars(s, profile)}</div>
      </div>
      ${runners.length ? `<div class="sheet-mates"><h3>Shell-mates</h3><div>${runners.slice(0, MATES).map(mate).join('')}</div></div>` : ''}
    </section>

    <footer class="sheet-foot">
      <div><strong>Which turtle are you?</strong> Take the quiz at ${esc(site)}</div>
      <div class="sheet-link">${esc(shareUrl)}</div>
      <div class="sheet-credit">${credit(s)}</div>
    </footer>
  </div>`;
}
