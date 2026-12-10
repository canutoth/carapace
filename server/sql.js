// every query the api runs, shared by the node sqlite store and the cloudflare d1 store

export const REPORTS_TO_HIDE = 3;
export const COMMENTS_PER_PAGE = 200;

export const SQL = {
  insertResult: 'INSERT INTO results (answers, predicted, created_at) VALUES (?, ?, ?)',
  getResult: 'SELECT id, created_at FROM results WHERE id = ?',
  saveFeedback: 'UPDATE results SET rating = ?, chosen = ?, feedback_at = ? WHERE id = ?',
  feedback: 'SELECT answers, predicted, rating, chosen FROM results WHERE feedback_at IS NOT NULL ORDER BY id',
  resultCounts: 'SELECT predicted id, COUNT(*) n FROM results GROUP BY predicted',
  commentCounts: 'SELECT species id, COUNT(*) n FROM comments WHERE hidden = 0 GROUP BY species',
  totalResults: 'SELECT COUNT(*) n FROM results',
  feedbackSummary: 'SELECT COUNT(*) n, AVG(rating) avg FROM results WHERE feedback_at IS NOT NULL',
  listComments: `SELECT id, name, body, created_at, hue FROM comments WHERE species = ? AND hidden = 0 ORDER BY created_at DESC LIMIT ${COMMENTS_PER_PAGE}`,
  findDuplicate: 'SELECT 1 FROM comments WHERE species = ? AND body = ? AND created_at > ?',
  insertComment: 'INSERT INTO comments (species, name, body, created_at, ip_hash, hue) VALUES (?, ?, ?, ?, ?, ?)',
  report: `UPDATE comments SET reports = reports + 1, hidden = CASE WHEN reports + 1 >= ${REPORTS_TO_HIDE} THEN 1 ELSE hidden END WHERE id = ?`,
  loadParams: 'SELECT params FROM model WHERE id = 1',
  saveParams: 'INSERT INTO model (id, params, updated_at) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET params = excluded.params, updated_at = excluded.updated_at',
  countHits: 'SELECT COUNT(*) n FROM hits WHERE key = ? AND at > ?',
  addHit: 'INSERT INTO hits (key, at) VALUES (?, ?)',
  sweepHits: 'DELETE FROM hits WHERE at < ?',
};

export const toCountMap = (rows) => Object.fromEntries(rows.map((r) => [r.id, r.n]));

// stats() result from its four queries, same shape on both stores
export const statsFrom = ({ total, counts, comments, feedback }) => ({
  total: total.n,
  counts: toCountMap(counts),
  comments: toCountMap(comments),
  feedback: feedback.n,
  avgRating: feedback.avg,
});
