// cloudflare d1 versions of the node store and rate limiter: same methods, async

import { SQL, statsFrom } from '../server/sql.js';

const DAY = 24 * 60 * 60_000; // longest limit window, older hits are swept
const SWEEP_CHANCE = 0.02; // sweep on about 1 in 50 hits instead of running a cron

export function createD1Store(DB) {
  const q = (sql, ...args) => (args.length ? DB.prepare(sql).bind(...args) : DB.prepare(sql));

  return {
    async insertResult(answers, predicted, now = Date.now()) {
      return (await q(SQL.insertResult, JSON.stringify(answers), predicted, now).run()).meta.last_row_id;
    },
    getResult: (id) => q(SQL.getResult, id).first(),
    saveFeedback: (id, rating, chosen, now = Date.now()) => q(SQL.saveFeedback, rating, chosen, now, id).run(),
    async stats() {
      const [total, counts, comments, feedback] = await DB.batch([
        q(SQL.totalResults), q(SQL.resultCounts), q(SQL.commentCounts), q(SQL.feedbackSummary),
      ]);
      return statsFrom({ total: total.results[0], counts: counts.results, comments: comments.results, feedback: feedback.results[0] });
    },
    listComments: async (species) => (await q(SQL.listComments, species).all()).results,
    isDuplicateComment: async (species, body, since) => !!(await q(SQL.findDuplicate, species, body, since).first()),
    async insertComment({ species, name, body, createdAt, ipHash, hue }) {
      return (await q(SQL.insertComment, species, name, body, createdAt, ipHash, hue).run()).meta.last_row_id;
    },
    reportComment: (id) => q(SQL.report, id).run(),
    async loadParams() {
      const row = await q(SQL.loadParams).first();
      return row ? JSON.parse(row.params) : null;
    },
  };
}

// sliding window limiter on a hits table, since workers dont share memory between requests
export function createD1Limiter(DB) {
  return async function limited(key, max, windowMs) {
    const now = Date.now();
    const { n } = await DB.prepare(SQL.countHits).bind(key, now - windowMs).first();
    if (n >= max) return true;
    const writes = [DB.prepare(SQL.addHit).bind(key, now)];
    if (Math.random() < SWEEP_CHANCE) writes.push(DB.prepare(SQL.sweepHits).bind(now - DAY));
    await DB.batch(writes);
    return false;
  };
}
