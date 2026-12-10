// node sqlite store for comments, quiz results + feedback, and the trained model
// the schema lives in migrations/ (shared with d1), every query is prepared once here

import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { SQL, statsFrom } from './sql.js';

const MIGRATIONS = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations');

const hasColumn = (db, table, col) => db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === col);

function applySchema(db) {
  db.exec('PRAGMA journal_mode = WAL;');
  for (const f of readdirSync(MIGRATIONS).filter((x) => x.endsWith('.sql')).sort()) db.exec(readFileSync(join(MIGRATIONS, f), 'utf8'));
  // dbs from before the avatar hue column: add it and give old comments a random hue
  if (!hasColumn(db, 'comments', 'hue')) {
    db.exec('ALTER TABLE comments ADD COLUMN hue INTEGER');
    db.exec('UPDATE comments SET hue = abs(random() % 360) WHERE hue IS NULL');
  }
}

export function openDatabase(path) {
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  applySchema(db);
  const sql = Object.fromEntries(Object.entries(SQL).map(([k, q]) => [k, db.prepare(q)]));

  return {
    insertResult(answers, predicted, now = Date.now()) {
      return Number(sql.insertResult.run(JSON.stringify(answers), predicted, now).lastInsertRowid);
    },
    getResult: (id) => sql.getResult.get(id),
    saveFeedback: (id, rating, chosen, now = Date.now()) => sql.saveFeedback.run(rating, chosen, now, id),
    allFeedback: () => sql.feedback.all().map((r) => ({ ...r, answers: JSON.parse(r.answers) })),
    stats: () => statsFrom({
      total: sql.totalResults.get(),
      counts: sql.resultCounts.all(),
      comments: sql.commentCounts.all(),
      feedback: sql.feedbackSummary.get(),
    }),
    listComments: (species) => sql.listComments.all(species),
    isDuplicateComment: (species, body, since) => !!sql.findDuplicate.get(species, body, since),
    insertComment({ species, name, body, createdAt, ipHash, hue }) {
      return Number(sql.insertComment.run(species, name, body, createdAt, ipHash, hue).lastInsertRowid);
    },
    reportComment: (id) => sql.report.run(id),
    saveParams: (params) => sql.saveParams.run(JSON.stringify(params), params.updatedAt),
  };
}
