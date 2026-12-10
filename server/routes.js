// the json api, the same on node and on cloudflare. a request comes in as
// { method, pathname, query, ip, readJson } and goes out as { status, body }
// each route is [method, path regex, handler(ctx)], first match wins. store, model and limiter
// methods are awaited, so they can be sync (node sqlite) or async (d1)

import { HttpError } from './errors.js';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const LIMITS = {
  results: [30, HOUR], // quiz results per ip
  comments: [5, 10 * 60_000],
  reports: [1, DAY], // per ip per comment
};
const FEEDBACK_WINDOW = 7 * DAY;
const DUPLICATE_WINDOW = 10 * 60_000;
const COMMENT_MAX = 1000;
const NAME_MAX = 40;
const DEFAULT_NAME = 'Anonymous Hatchling';

const reply = (status, body) => ({ status, body });

// strip control chars (keeps tab/newline), trim and cap length
const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);

export function createApi({ db, model, questions, speciesIds, limited }) {
  const validAnswers = (a) => Array.isArray(a) && a.length === questions.length
    && a.every((v, i) => v === null || v === -1 || (Number.isInteger(v) && v >= 0 && v < questions[i].options.length));

  const tooMany = (key, [max, windowMs]) => limited(key, max, windowMs);

  const routes = [
    ['GET', /^\/api\/model$/, async () => reply(200, await model.getParams())],

    ['GET', /^\/api\/stats$/, async () => {
      const [stats, params] = await Promise.all([db.stats(), model.getParams()]);
      return reply(200, { ...stats, trainedOn: params.trainedOn });
    }],

    // the client only sends answers, the server recomputes the winner itself so a tampered
    // client cant poison the training data with fake predictions
    ['POST', /^\/api\/results$/, async ({ ip, readJson }) => {
      if (await tooMany(`r:${ip}`, LIMITS.results)) return reply(429, { error: 'Slow down, speedy turtle — try again later.' });
      const { answers } = await readJson();
      if (!validAnswers(answers)) throw new HttpError(400, 'Invalid answers');
      const predicted = await model.predict(answers);
      return reply(201, { resultId: await db.insertResult(answers, predicted), predicted });
    }],

    // feedback only attaches to a result the server logged itself, within a week
    ['POST', /^\/api\/results\/(\d+)\/feedback$/, async ({ match, readJson }) => {
      const body = await readJson();
      const rating = Number(body.rating);
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new HttpError(400, 'Rating must be 1–5');
      const chosen = body.chosen ? String(body.chosen) : null;
      if (chosen && !speciesIds.has(chosen)) throw new HttpError(400, 'Unknown species');
      const row = await db.getResult(Number(match[1]));
      if (!row) throw new HttpError(404, 'Result not found');
      if (Date.now() - row.created_at > FEEDBACK_WINDOW) throw new HttpError(410, 'Feedback window closed');
      await db.saveFeedback(row.id, rating, chosen);
      model.feedbackAdded();
      return reply(200, { ok: true });
    }],

    ['GET', /^\/api\/comments$/, async ({ query }) => {
      const species = query.get('species');
      if (!speciesIds.has(species)) throw new HttpError(404, 'Unknown species');
      return reply(200, { comments: await db.listComments(species) });
    }],

    ['POST', /^\/api\/comments$/, async ({ ip, readJson }) => {
      const body = await readJson();
      if (body.website) return reply(201, { ok: true }); // honeypot, silently drop bots
      const species = String(body.species || '');
      if (!speciesIds.has(species)) throw new HttpError(404, 'Unknown species');
      const text = clean(body.body, COMMENT_MAX);
      const name = clean(body.name, NAME_MAX) || DEFAULT_NAME;
      if (text.length < 2) throw new HttpError(400, 'Your comment is a little too short.');
      if (await tooMany(`c:${ip}`, LIMITS.comments)) return reply(429, { error: 'Easy there — max 5 comments every 10 minutes.' });
      const now = Date.now();
      if (await db.isDuplicateComment(species, text, now - DUPLICATE_WINDOW)) throw new HttpError(409, 'Looks like you already posted that.');
      const hue = Math.floor(Math.random() * 360); // avatar colour, picked once and stored with the comment
      const id = await db.insertComment({ species, name, body: text, createdAt: now, ipHash: ip, hue });
      return reply(201, { comment: { id, name, body: text, created_at: now, hue } });
    }],

    // repeat reports from the same ip are accepted but not counted
    ['POST', /^\/api\/comments\/(\d+)\/report$/, async ({ ip, match }) => {
      if (!(await tooMany(`rep:${ip}:${match[1]}`, LIMITS.reports))) await db.reportComment(Number(match[1]));
      return reply(200, { ok: true });
    }],
  ];

  return async function handleApi(req) {
    for (const [method, pattern, handler] of routes) {
      const match = req.method === method && req.pathname.match(pattern);
      if (match) return handler({ ...req, match });
    }
    return reply(404, { error: 'Not found' });
  };
}
