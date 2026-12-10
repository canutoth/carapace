// bits of markup reused across views

import { TRAITS, TRAIT_LABELS, matchPercent } from '../model.js';
import { esc } from '../lib/text.js';
import { photo } from './media.js';

// the "shell-print": species bars with the taker as a gold dot on top
export function traitBars(s, profile) {
  const legend = `<div class="legend"><span><i style="background:linear-gradient(90deg,#7fb069,#2f6b4f)"></i>${esc(s.common)}</span>${profile ? '<span><i style="background:#d9a441"></i>You</span>' : ''}</div>`;
  const rows = TRAITS.map((t) => {
    const you = profile ? `<div class="you" style="left:${profile.u[t] * 10}%" title="You: ${profile.u[t].toFixed(1)}"></div>` : '';
    return `<div class="trait-row"><span class="l">${TRAIT_LABELS[t][0]}</span>
    <div class="track"><div class="them" style="width:${s.traits[t] * 10}%"></div>${you}</div>
    <span>${TRAIT_LABELS[t][1]}</span></div>`;
  }).join('');
  return `${legend}<div class="traits">${rows}</div>`;
}

// one row in a species list: thumb, name, a subtitle and optionally a match %
export function speciesRow(s, { subtitle = s.tagline, pct = null } = {}) {
  return `<a class="runner" href="#/species/${s.id}"><span class="thumb">${photo(s, { size: 'thumb' })}</span>
    <span><strong>${esc(s.common)}</strong><small>${esc(subtitle)}</small></span>${pct == null ? '' : `<span class="pct">${pct}%</span>`}</a>`;
}

export const rankedRow = (row) => speciesRow(row.species, { pct: matchPercent(row) });

export const strengthsList = (s) => `<ul class="strengths">${s.strengths.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
