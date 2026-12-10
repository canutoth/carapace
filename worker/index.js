// carapace on cloudflare workers: static files come straight from the assets in public/,
// /api/* runs the same routes as the node server against d1
// dev: npm run cf:dev · deploy: npm run cf:deploy (see README)

import { QUESTIONS } from '../public/js/questions.js';
import { createApi } from '../server/routes.js';
import { HttpError } from '../server/errors.js';
import { createD1Store, createD1Limiter } from './d1.js';
import { createWorkerModel } from './model.js';

const BODY_LIMIT = 16_384;
const DAY = 24 * 60 * 60_000;
const HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: HEADERS });

async function readJson(request) {
  if (Number(request.headers.get('content-length')) > BODY_LIMIT) throw new HttpError(413, 'Payload too large');
  const text = await request.text();
  if (text.length > BODY_LIMIT) throw new HttpError(413, 'Payload too large');
  try { return JSON.parse(text || '{}'); } catch { throw new HttpError(400, 'Invalid JSON'); }
}

// ips are never stored raw: sha-256 with a secret salt that rotates daily, so a hash cant be tied
// to an ip or followed across days. without the IP_SALT secret the salt is random per isolate,
// which still keeps ips private but makes rate limits leakier
let fallbackSalt = null; // workers cant make random values at load time, so its made on first use
async function hashIp(ip, secret) {
  secret ||= (fallbackSalt ||= crypto.randomUUID());
  const day = Math.floor(Date.now() / DAY);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${secret}:${day}:${ip}`));
  return [...new Uint8Array(digest).slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

let api = null; // built once per isolate
function apiFor(env) {
  if (!api) {
    const store = createD1Store(env.DB);
    const model = createWorkerModel({ store, questions: QUESTIONS });
    api = createApi({ db: store, model, questions: QUESTIONS, speciesIds: model.speciesIds, limited: createD1Limiter(env.DB) });
  }
  return api;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    try {
      const { status, body } = await apiFor(env)({
        method: request.method,
        pathname: url.pathname,
        query: url.searchParams,
        ip: await hashIp(request.headers.get('cf-connecting-ip') || '', env.IP_SALT),
        readJson: () => readJson(request),
      });
      return json(status, body);
    } catch (e) {
      // HttpErrors carry a status and a safe message, anything else is a bug
      if (!e.status) console.error(e);
      return json(e.status || 500, { error: e.status ? e.message : 'Server error' });
    }
  },
};
