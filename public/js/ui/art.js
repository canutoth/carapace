// hand drawn svg art: the procedural turtle, the hero swimmer, the quiz hatchling and waves

import { esc } from '../lib/text.js';
import { hashString } from '../lib/rng.js';

// base hue per shell family, each species gets a small tint around it
const CATEGORY_HUE = {
  sea: 186, tortoise: 36, 'pond-box': 140, 'asian-river': 95, 'mud-musk': 25, snapping: 75,
  softshell: 160, 'side-neck-austral': 200, 'side-neck-afro': 55, prehistoric: 28,
};

// top down turtle tinted by family, used when theres no photo
export function turtleArt(s, { bg = true } = {}) {
  const hue = (CATEGORY_HUE[s.category] ?? 120) + (hashString(s.id) % 30) - 15;
  const shell = `hsl(${hue} 45% 42%)`, rim = `hsl(${hue} 40% 28%)`, skin = `hsl(${(hue + 40) % 360} 30% 58%)`, line = `hsl(${hue} 50% 22%)`;
  const soft = s.category === 'softshell';
  const flippers = s.category === 'sea' || (s.category === 'prehistoric' && s.traits.aquatic >= 9);
  const fl = flippers ? 'rx="26" ry="9"' : 'rx="11" ry="8"';
  const neck = s.category === 'side-neck-austral' && s.traits.quirk >= 7 ? 44 : 22;
  const scutes = soft ? '' : `<g fill="none" stroke="${line}" stroke-width="3" stroke-linejoin="round" opacity=".75">
      <path d="M100 82 l16 9 v18 l-16 9 l-16 -9 v-18 z"/><path d="M100 82 v-26 M116 91 l22 -12 M116 109 l22 12 M100 118 v26 M84 109 l-22 12 M84 91 l-22 -12"/></g>`;
  const spots = `<g fill="${rim}" opacity=".35">${[0, 1, 2, 3, 4, 5].map((i) => `<circle cx="${80 + (i % 3) * 20}" cy="${84 + Math.floor(i / 3) * 30}" r="4"/>`).join('')}</g>`;
  const background = bg
    ? `<defs><radialGradient id="g${s.id}" cx="50%" cy="40%" r="75%"><stop offset="0" stop-color="hsl(${hue} 40% 92%)"/><stop offset="1" stop-color="hsl(${hue} 35% 78%)"/></radialGradient></defs><rect width="200" height="200" fill="url(#g${s.id})"/>`
    : '';
  return `<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Illustration of ${esc(s.common)}" preserveAspectRatio="xMidYMid slice">
    ${background}
    <g fill="${skin}">
      <ellipse cx="58" cy="72" ${fl} transform="rotate(-35 58 72)"/><ellipse cx="142" cy="72" ${fl} transform="rotate(35 142 72)"/>
      <ellipse cx="64" cy="138" rx="10" ry="7" transform="rotate(35 64 138)"/><ellipse cx="136" cy="138" rx="10" ry="7" transform="rotate(-35 136 138)"/>
      <rect x="93" y="${58 - neck}" width="14" height="${neck + 6}" rx="7"/><ellipse cx="100" cy="${56 - neck}" rx="13" ry="15"/>
      <path d="M100 150 l-5 16 h10 z"/>
    </g>
    <circle cx="94" cy="${50 - neck}" r="2.6" fill="${line}"/><circle cx="106" cy="${50 - neck}" r="2.6" fill="${line}"/>
    <ellipse cx="100" cy="100" rx="${soft ? 50 : 44}" ry="${soft ? 52 : 50}" fill="${rim}"/>
    <ellipse cx="100" cy="100" rx="${soft ? 46 : 38}" ry="${soft ? 48 : 44}" fill="${shell}"/>
    ${soft ? spots : scutes}
  </svg>`;
}

// the swimming turtle in the home hero
export function heroArt() {
  const bubbles = [60, 120, 300, 340, 250]
    .map((x, i) => `<circle class="bubble" cx="${x}" cy="${330 - i * 10}" r="${4 + (i % 3) * 3}" fill="none" stroke="#bfe3dc" stroke-width="2" style="animation-delay:${i * 1.2}s"/>`)
    .join('');
  return `<svg viewBox="0 0 400 400" aria-hidden="true">
    <defs><radialGradient id="glow" cx="50%" cy="45%" r="50%"><stop offset="0" stop-color="#6fb7ad" stop-opacity=".45"/><stop offset="1" stop-color="#6fb7ad" stop-opacity="0"/></radialGradient></defs>
    <circle cx="200" cy="190" r="190" fill="url(#glow)"/>
    ${bubbles}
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

// the little hatchling that crawls along the quiz progress beach
export const hatchlingArt = () => `<svg viewBox="0 0 64 64"><g fill="#7fb069"><ellipse cx="14" cy="22" rx="6" ry="4" transform="rotate(-35 14 22)"/><ellipse cx="50" cy="22" rx="6" ry="4" transform="rotate(35 50 22)"/><ellipse cx="15" cy="46" rx="5" ry="3.5" transform="rotate(35 15 46)"/><ellipse cx="49" cy="46" rx="5" ry="3.5" transform="rotate(-35 49 46)"/><ellipse cx="32" cy="11" rx="6.5" ry="7.5"/></g><ellipse cx="32" cy="34" rx="16" ry="18" fill="#2f6b4f"/><ellipse cx="32" cy="34" rx="13" ry="15" fill="#4f8f5d"/><path d="M32 27 l5 3 v6 l-5 3 l-5 -3 v-6 z" fill="none" stroke="#2f6b4f" stroke-width="1.6"/></svg>`;

export const waveArt = (fill) => `<svg viewBox="0 0 2880 120" preserveAspectRatio="none"><path fill="${fill}" d="M0 60 C 240 10 480 110 720 60 S 1200 10 1440 60 S 1920 110 2160 60 S 2640 10 2880 60 V120 H0 Z"/></svg>`;
