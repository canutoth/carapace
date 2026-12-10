// how it works page, shows the live learned weights from the server

import { TRAITS, TRAIT_LABELS } from '../model.js';
import { state } from '../state.js';
import { fmt, plural } from '../lib/text.js';

function alphaRows(alpha) {
  return TRAITS.map((t) => `<div class="trait-row"><span class="l">${TRAIT_LABELS[t][0]} ↔</span><div class="track"><div class="them" style="width:${Math.min(100, alpha[t] * 25)}%"></div></div><span>${TRAIT_LABELS[t][1]} · ×${alpha[t].toFixed(2)}</span></div>`).join('');
}

export function viewAbout(main) {
  const p = state.params;
  main.innerHTML = `<div class="narrow prose" style="padding:48px 0">
    <h1>How Carapace works</h1>
    <p class="lead-text">Personality quizzes usually tally points by hand. Carapace uses a small decision model built on real turtle biology, and it keeps learning from the people who take it.</p>
    <h2>1. Every species has a shell-print</h2>
    <p>Each of the ${fmt(state.species.length)} species is scored from 0 to 10 on 14 traits taken from its real biology: how aquatic it is, how far it roams, its size, lifespan, boldness, sociability, diet, activity rhythm, adaptability, armour, oddness, energy, climate and age of lineage. It also gets a home region and a family group.</p>
    <h2>2. Your answers build your shell-print</h2>
    <p>Each answer option nudges a few traits toward a target value; “Snap. Instantly.” pushes boldness toward 10, for example. Your profile is the weighted average of those nudges. Confidence in each trait grows with how many questions touched it. Some questions also vote for regions (“Which landscape calls you?”) or for families (“Which shell feels like yours?”).</p>
    <h2>3. The model ranks every turtle</h2>
    <div class="formula">distance = Σ αₜ·cₜ·(youₜ − speciesₜ)² / Σ αₜ·cₜ<br>effective distance = distance × e<sup>−(γ·region-share + κ·family-share + β)</sup><br>match % = 100 − 10·√(effective distance)</div>
    <p>Here <code>cₜ</code> is how confident we are about your trait t, <code>αₜ</code> is how much that trait matters, and <code>β</code> is a small per-species correction. Your region and family answers can shrink a species’ distance by about half at most, so they settle close calls between similar turtles but never outweigh a clearly closer one. The smallest effective distance wins. The match percentage comes from the same number, so a higher percentage always means a closer turtle. Your shell-mates are the next closest.</p>
    <h2>4. It learns from your feedback</h2>
    <p>On the result page you can rate the match and say “actually, I’m more of a…”. The server replays all feedback as pairwise ranking updates, the way a learning-to-rank model does: when someone says turtle B fits better than turtle A, the trait weights, affinities and biases shift so that B would outrank A for that profile. A pull back toward the starting values keeps a handful of votes from taking over. The model has trained on <strong>${fmt(p.trainedOn)}</strong> feedback ${plural(p.trainedOn, 'submission')} so far.</p>
    <h3>Current learned trait importance (αₜ)</h3>
    <div class="traits" style="margin:16px 0 24px">${alphaRows(p.alpha)}</div>
    <p class="muted">Region weight γ = ${p.gamma.toFixed(2)} · family weight κ = ${p.kappa.toFixed(2)}</p>
    <h2>Privacy</h2>
    <p>No accounts and no tracking. Your quiz answers are stored anonymously to train the model. Comments carry only the nickname you choose. Your progress and last result stay in your own browser.</p>
    <p><a class="btn" href="#/quiz">Take the quiz →</a></p>
  </div>`;
}
