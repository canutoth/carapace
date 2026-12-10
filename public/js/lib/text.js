// pure string helpers, no dom so node scripts can use them too

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

// every interpolated value goes thru this, its also the xss defence
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => HTML_ESCAPES[c]);

// lowercase and strip accents so "cienegas" finds "Ciénegas"
export const fold = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export const fmt = (n) => Number(n || 0).toLocaleString('en');

export const article = (word) => (/^[aeiou]/i.test(word) ? 'an' : 'a');

export const plural = (n, one, many = `${one}s`) => (n === 1 ? one : many);

const TIME_UNITS = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]];

export function timeAgo(ms, now = Date.now()) {
  const s = Math.round((now - ms) / 1000);
  for (const [unit, secs] of TIME_UNITS) {
    if (s >= secs) {
      const v = Math.floor(s / secs);
      return `${v} ${plural(v, unit)} ago`;
    }
  }
  return 'just now';
}

// size text without its trailing weight, since weight has its own box in "at a glance"
const TRAILING_WEIGHT = /\s*(,|;|\band\b)\s*[a-z ~]*\d[\d.,–+\- ]*\s*(kg|g|t|tonnes?|lb)\+?(\s*\([^)]*\))?$/i;
export const sizeWithoutWeight = (size) => size.replace(TRAILING_WEIGHT, '');
