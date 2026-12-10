// retrains the model for the cloudflare deploy: pulls every feedback row from d1, replays it
// with the same train() the node server uses, and writes the params back to d1. the worker
// picks them up within a minute. run it by hand or from the daily github action
// usage: node scripts/cf-retrain.mjs [--local]   (--local = the wrangler dev database)

import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { QUESTIONS } from '../public/js/questions.js';
import { calibrate, train } from '../public/js/model.js';
import { SQL } from '../server/sql.js';
import { ROOT, loadSpecies } from './lib/paths.mjs';

const DATABASE = 'carapace';
const where = process.argv.includes('--local') ? '--local' : '--remote';

const wrangler = (...args) => execFileSync('npx', ['wrangler', 'd1', 'execute', DATABASE, where, ...args], {
  cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 256 * 1024 * 1024,
});

// --json prints an array with one result set per statement
const query = (sql) => {
  const out = wrangler('--json', '--command', sql);
  return JSON.parse(out.slice(out.indexOf('['))).at(-1).results;
};

const sqlString = (s) => `'${String(s).replaceAll("'", "''")}'`;
const bindSql = (sql, args) => { let i = 0; return sql.replace(/\?/g, () => (typeof args[i] === 'string' ? sqlString(args[i++]) : String(args[i++]))); };

const feedback = query(SQL.feedback).map((r) => ({ ...r, answers: JSON.parse(r.answers) }));
const species = loadSpecies();
const started = Date.now();
const params = { ...train(QUESTIONS, species, feedback, { hub: calibrate(QUESTIONS, species) }), updatedAt: Date.now() };
console.log(`Trained on ${feedback.length} feedback rows in ${Date.now() - started} ms (γ ${params.gamma.toFixed(2)}, κ ${params.kappa.toFixed(2)})`);

// the params json is ~20 KB, too big to pass comfortably as --command, so it goes in a file
const dir = mkdtempSync(join(tmpdir(), 'carapace-'));
try {
  const file = join(dir, 'params.sql');
  writeFileSync(file, `${bindSql(SQL.saveParams, [JSON.stringify(params), params.updatedAt])};\n`);
  wrangler('--file', file, ...(where === '--remote' ? ['--yes'] : []));
} finally {
  rmSync(dir, { recursive: true, force: true });
}
console.log(`Saved params to the ${where.slice(2)} d1 database`);
