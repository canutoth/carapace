// Carapace server: static files + a tiny JSON API on Node's built-in http and sqlite.
// No dependencies. Run: node server.js   (PORT env var, default 3000)
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { join, extname, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { QUESTIONS } from './public/js/questions.js';
import { buildProfile, rankSpecies, train, defaultParams, calibrate } from './public/js/model.js';

const ROOT = dirname(fileURLToPath(import.meta.url));
const PUBLIC = join(ROOT, 'public');
const PORT = Number(process.env.PORT) || 3000;
const SPECIES_FILE = join(PUBLIC, 'data', 'species.json');

if (!existsSync(SPECIES_FILE)) {
  console.error('public/data/species.json is missing. Run: npm run build-data');
  process.exit(1);
}
const SPECIES = JSON.parse(readFileSync(SPECIES_FILE, 'utf8'));
const SPECIES_IDS = new Set(SPECIES.map((s) => s.id));

// ── Database ────────────────────────────────────────────────────────────
mkdirSync(join(ROOT, 'data'), { recursive: true });
const db = new DatabaseSync(process.env.DB_PATH || join(ROOT, 'data', 'carapace.sqlite'));
db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    species TEXT NOT NULL,
    name TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    ip_hash TEXT,
    reports INTEGER NOT NULL DEFAULT 0,
    hidden INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS comments_species ON comments(species, hidden, created_at);
  CREATE TABLE IF NOT EXISTS results (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    answers TEXT NOT NULL,
    predicted TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    rating INTEGER,
    chosen TEXT,
    feedback_at INTEGER
  );
  CREATE INDEX IF NOT EXISTS results_predicted ON results(predicted);
  CREATE TABLE IF NOT EXISTS model (id INTEGER PRIMARY KEY CHECK (id = 1), params TEXT NOT NULL, updated_at INTEGER NOT NULL);
`);
// Each comment's avatar colour (a hue, 0–359) is picked at random once, when it is posted, and kept.
// Older databases get the column added; their existing comments get a random hue each.
if (!db.prepare('PRAGMA table_info(comments)').all().some((c) => c.name === 'hue')) {
  db.exec('ALTER TABLE comments ADD COLUMN hue INTEGER');
  db.exec('UPDATE comments SET hue = abs(random() % 360) WHERE hue IS NULL');
}

// ── Model training (replays all feedback; debounced) ────────────────────
let params = defaultParams();
const saved = db.prepare('SELECT params FROM model WHERE id = 1').get();
if (saved) { try { params = JSON.parse(saved.params); } catch { /* retrain below */ } }

const HUB = calibrate(QUESTIONS, SPECIES); // hubness offsets, deterministic
let trainTimer = null;
function retrain() {
  const rows = db.prepare('SELECT answers, predicted, rating, chosen FROM results WHERE feedback_at IS NOT NULL ORDER BY id').all();
  const feedback = rows.map((r) => ({ answers: JSON.parse(r.answers), predicted: r.predicted, rating: r.rating, chosen: r.chosen }));
  const t0 = Date.now();
  params = train(QUESTIONS, SPECIES, feedback, { hub: HUB });
  params.updatedAt = Date.now();
  db.prepare('INSERT INTO model (id, params, updated_at) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET params = excluded.params, updated_at = excluded.updated_at')
    .run(JSON.stringify(params), params.updatedAt);
  console.log(`[model] retrained on ${feedback.length} feedback rows in ${Date.now() - t0} ms`);
}
function scheduleRetrain() {
  clearTimeout(trainTimer);
  trainTimer = setTimeout(() => { try { retrain(); } catch (e) { console.error('[model] training failed', e); } }, 1500);
}
retrain();

// ── Helpers ─────────────────────────────────────────────────────────────
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };

function send(res, status, body, headers = {}) {
  const isObj = typeof body === 'object' && !Buffer.isBuffer(body);
  res.writeHead(status, { 'Content-Type': isObj ? MIME['.json'] : 'text/plain; charset=utf-8', ...headers });
  res.end(isObj ? JSON.stringify(body) : body);
}

function readJson(req, limit = 16_384) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(Object.assign(new Error('Payload too large'), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch { reject(Object.assign(new Error('Invalid JSON'), { status: 400 })); } });
    req.on('error', reject);
  });
}

// Anonymous rate limiting: hash IP in memory only (never stored raw).
const SALT = Math.random().toString(36);
const ipHash = (req) => createHash('sha256').update(SALT + (req.headers['x-forwarded-for']?.split(',')[0].trim() || req.socket.remoteAddress || '')).digest('hex').slice(0, 16);
const buckets = new Map();
function rateLimited(key, max, windowMs) {
  const now = Date.now();
  const arr = (buckets.get(key) || []).filter((t) => now - t < windowMs);
  if (arr.length >= max) { buckets.set(key, arr); return true; }
  arr.push(now); buckets.set(key, arr); return false;
}
setInterval(() => { const now = Date.now(); for (const [k, v] of buckets) if (!v.some((t) => now - t < 3_600_000)) buckets.delete(k); }, 600_000).unref();

const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);

function validAnswers(a) {
  return Array.isArray(a) && a.length === QUESTIONS.length &&
    a.every((v, i) => v === null || v === -1 || (Number.isInteger(v) && v >= 0 && v < QUESTIONS[i].options.length));
}

// ── API ─────────────────────────────────────────────────────────────────
async function api(req, res, url) {
  const p = url.pathname;
  const m = req.method;

  if (m === 'GET' && p === '/api/model') return send(res, 200, params);

  if (m === 'GET' && p === '/api/stats') {
    const counts = Object.fromEntries(db.prepare('SELECT predicted id, COUNT(*) n FROM results GROUP BY predicted').all().map((r) => [r.id, r.n]));
    const comments = Object.fromEntries(db.prepare('SELECT species id, COUNT(*) n FROM comments WHERE hidden = 0 GROUP BY species').all().map((r) => [r.id, r.n]));
    const total = db.prepare('SELECT COUNT(*) n FROM results').get().n;
    const fb = db.prepare('SELECT COUNT(*) n, AVG(rating) avg FROM results WHERE feedback_at IS NOT NULL').get();
    return send(res, 200, { total, counts, comments, feedback: fb.n, avgRating: fb.avg, trainedOn: params.trainedOn });
  }

  if (m === 'POST' && p === '/api/results') {
    if (rateLimited('r:' + ipHash(req), 30, 3_600_000)) return send(res, 429, { error: 'Slow down, speedy turtle — try again later.' });
    const body = await readJson(req);
    if (!validAnswers(body.answers)) return send(res, 400, { error: 'Invalid answers' });
    const profile = buildProfile(QUESTIONS, body.answers);
    const top = rankSpecies(profile, SPECIES, params)[0].species.id;
    const info = db.prepare('INSERT INTO results (answers, predicted, created_at) VALUES (?, ?, ?)').run(JSON.stringify(body.answers), top, Date.now());
    return send(res, 201, { resultId: Number(info.lastInsertRowid), predicted: top });
  }

  let mm;
  if (m === 'POST' && (mm = p.match(/^\/api\/results\/(\d+)\/feedback$/))) {
    const body = await readJson(req);
    const rating = Number(body.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) return send(res, 400, { error: 'Rating must be 1–5' });
    const chosen = body.chosen ? String(body.chosen) : null;
    if (chosen && !SPECIES_IDS.has(chosen)) return send(res, 400, { error: 'Unknown species' });
    const row = db.prepare('SELECT id, created_at FROM results WHERE id = ?').get(Number(mm[1]));
    if (!row) return send(res, 404, { error: 'Result not found' });
    if (Date.now() - row.created_at > 7 * 86_400_000) return send(res, 410, { error: 'Feedback window closed' });
    db.prepare('UPDATE results SET rating = ?, chosen = ?, feedback_at = ? WHERE id = ?').run(rating, chosen, Date.now(), row.id);
    scheduleRetrain();
    return send(res, 200, { ok: true });
  }

  if (m === 'GET' && p === '/api/comments') {
    const species = url.searchParams.get('species');
    if (!SPECIES_IDS.has(species)) return send(res, 404, { error: 'Unknown species' });
    const rows = db.prepare('SELECT id, name, body, created_at, hue FROM comments WHERE species = ? AND hidden = 0 ORDER BY created_at DESC LIMIT 200').all(species);
    return send(res, 200, { comments: rows });
  }

  if (m === 'POST' && p === '/api/comments') {
    const body = await readJson(req);
    if (body.website) return send(res, 201, { ok: true }); // honeypot: silently drop bots
    const species = String(body.species || '');
    if (!SPECIES_IDS.has(species)) return send(res, 404, { error: 'Unknown species' });
    const text = clean(body.body, 1000);
    const name = clean(body.name, 40) || 'Anonymous Hatchling';
    if (text.length < 2) return send(res, 400, { error: 'Your comment is a little too short.' });
    const h = ipHash(req);
    if (rateLimited('c:' + h, 5, 600_000)) return send(res, 429, { error: 'Easy there — max 5 comments every 10 minutes.' });
    const dup = db.prepare('SELECT 1 FROM comments WHERE species = ? AND body = ? AND created_at > ?').get(species, text, Date.now() - 600_000);
    if (dup) return send(res, 409, { error: 'Looks like you already posted that.' });
    const now = Date.now();
    const hue = Math.floor(Math.random() * 360); // avatar colour, chosen once and stored with the comment
    const info = db.prepare('INSERT INTO comments (species, name, body, created_at, ip_hash, hue) VALUES (?, ?, ?, ?, ?, ?)').run(species, name, text, now, h, hue);
    return send(res, 201, { comment: { id: Number(info.lastInsertRowid), name, body: text, created_at: now, hue } });
  }

  if (m === 'POST' && (mm = p.match(/^\/api\/comments\/(\d+)\/report$/))) {
    if (rateLimited('rep:' + ipHash(req) + ':' + mm[1], 1, 86_400_000)) return send(res, 200, { ok: true });
    db.prepare('UPDATE comments SET reports = reports + 1, hidden = CASE WHEN reports + 1 >= 3 THEN 1 ELSE hidden END WHERE id = ?').run(Number(mm[1]));
    return send(res, 200, { ok: true });
  }

  return send(res, 404, { error: 'Not found' });
}

// ── Static files ────────────────────────────────────────────────────────
function serveStatic(req, res, url) {
  let path = decodeURIComponent(url.pathname);
  if (path === '/') path = '/index.html';
  const file = normalize(join(PUBLIC, path));
  if (!file.startsWith(PUBLIC)) return send(res, 403, 'Forbidden');
  if (!existsSync(file) || !statSync(file).isFile()) {
    if (extname(path)) return send(res, 404, 'Not found'); // missing asset
    return serveFile(req, res, join(PUBLIC, 'index.html')); // SPA fallback for pretty paths
  }
  serveFile(req, res, file);
}

// Text assets are gzipped once and kept in memory (species.json: 860 KB → ~215 KB).
const gzCache = new Map();
function serveFile(req, res, file) {
  const ext = extname(file);
  // Code and data revalidate on every load (cheap 304s) so a deploy never leaves a visitor running
  // an old model.js against a new server; images and fonts may be cached for a day.
  const mtime = statSync(file).mtimeMs;
  const lastModified = new Date(Math.floor(mtime / 1000) * 1000).toUTCString();
  const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Last-Modified': lastModified, Vary: 'Accept-Encoding',
    'Cache-Control': /\.(html|js|css|json)$/.test(ext) ? 'no-cache' : 'public, max-age=86400' };
  const since = Date.parse(req.headers['if-modified-since'] || '');
  if (since && since >= Math.floor(mtime / 1000) * 1000) { res.writeHead(304, headers); return res.end(); }
  if (/\.(html|js|css|json|svg)$/.test(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
    let hit = gzCache.get(file);
    if (!hit || hit.mtime !== mtime) { hit = { mtime, body: gzipSync(readFileSync(file)) }; gzCache.set(file, hit); }
    res.writeHead(200, { ...headers, 'Content-Encoding': 'gzip' });
    return res.end(req.method === 'HEAD' ? undefined : hit.body);
  }
  res.writeHead(200, headers);
  res.end(req.method === 'HEAD' ? undefined : readFileSync(file));
}

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  try {
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
    serveStatic(req, res, url);
  } catch (e) {
    if (!res.headersSent) send(res, e.status || 500, { error: e.status ? e.message : 'Server error' });
    if (!e.status) console.error(e);
  }
}).listen(PORT, () => console.log(`🐢 Carapace running at http://localhost:${PORT}  (${SPECIES.length} species)`));
