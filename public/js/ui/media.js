// species photos, their credits, the drawn fallback and status pills

import { esc } from '../lib/text.js';
import { htmlToNode } from '../lib/dom.js';
import { STATUS } from '../catalog.js';
import { turtleArt } from './art.js';

// wikimedia only serves standard thumb widths (120, 250, 330, 500, 960...)
export const PHOTO_WIDTHS = { thumb: 250, tile: 500 };
export const sizedPhoto = (src, width) => (width ? src.replace(/\/\d+px-/, `/${width}px-`) : src);

// `related` only on the species page header, whose caption explains a borrowed genus photo.
// anywhere else a genus photo would repeat under several names so the species gets its drawing
export function photo(s, { size = 'card', related = false } = {}) {
  if (!s.image || (s.image.genusOnly && !related)) return turtleArt(s);
  const src = sizedPhoto(s.image.src, PHOTO_WIDTHS[size]);
  return `<img src="${esc(src)}" alt="${esc(s.common)}" loading="lazy" decoding="async" data-fallback="${esc(s.id)}" referrerpolicy="no-referrer">`;
}

// swap any broken photo for the species drawing
export function installPhotoFallback(lookup) {
  document.addEventListener('error', (e) => {
    const img = e.target;
    const s = img.tagName === 'IMG' && img.dataset.fallback && lookup(img.dataset.fallback);
    if (s) img.replaceWith(htmlToNode(turtleArt(s)));
  }, true);
}

const link = (href, text) => `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(text)}</a>`;

export function credit(s) {
  if (!s.image) return '<div class="credit">Illustration — no free photo available yet</div>';
  const c = s.image;
  const source = c.file ? `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(c.file)}` : s.wikiUrl;
  const borrowed = c.genusOnly ? `Photo shows a related <i>${esc(s.scientific.split(' ')[0])}</i> species · ` : '';
  const license = c.licenseUrl ? link(c.licenseUrl, c.license) : esc(c.license || '');
  return `<div class="credit">${borrowed}Photo: ${esc(c.artist || 'Wikimedia Commons')} · ${license} · ${link(source, 'source')}</div>`;
}

const STATUS_BADGE = { FOSSIL: '🦴 Fossil', EX: '✝ Extinct' };

export const statusPill = (s) => `<span class="pill status-${s.status}" title="${esc(STATUS[s.status])}">${STATUS_BADGE[s.status] || esc(s.status)}</span>`;
