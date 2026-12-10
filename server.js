// carapace server: static files + a tiny json api on nodes built in http and sqlite, no deps
// (worker/index.js is the same api on cloudflare workers + d1)
// run: node server.js   (PORT, default 3000; DB_PATH, default data/carapace.sqlite)

import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { QUESTIONS } from './public/js/questions.js';
import { openDatabase } from './server/db.js';
import { createModelService } from './server/model-service.js';
import { createApi } from './server/routes.js';
import { createStaticHandler, readJson, send } from './server/http.js';
import { clientIp, createIpHasher, createRateLimiter } from './server/rate-limit.js';

const ROOT = dirname(fileURLToPath(import.meta.url));
const PUBLIC = join(ROOT, 'public');
const PORT = Number(process.env.PORT) || 3000;
const DB_PATH = process.env.DB_PATH || join(ROOT, 'data', 'carapace.sqlite');
const SPECIES_FILE = join(PUBLIC, 'data', 'species.json');

if (!existsSync(SPECIES_FILE)) {
  console.error('public/data/species.json is missing. Run: npm run build-data');
  process.exit(1);
}
const species = JSON.parse(readFileSync(SPECIES_FILE, 'utf8'));

const db = openDatabase(DB_PATH);
const model = createModelService({ db, questions: QUESTIONS, species });
const handleApi = createApi({
  db,
  model,
  questions: QUESTIONS,
  speciesIds: new Set(species.map((s) => s.id)),
  limited: createRateLimiter(),
});
const ipHash = createIpHasher();
const serveStatic = createStaticHandler(PUBLIC);

const SECURITY_HEADERS = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin' };

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v);
  try {
    if (url.pathname.startsWith('/api/')) {
      const { status, body } = await handleApi({
        method: req.method,
        pathname: url.pathname,
        query: url.searchParams,
        ip: ipHash(clientIp(req)),
        readJson: () => readJson(req),
      });
      return send(res, status, body);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
    return serveStatic(req, res, url);
  } catch (e) {
    // HttpErrors carry a status and a safe message, anything else is a bug
    if (!res.headersSent) send(res, e.status || 500, { error: e.status ? e.message : 'Server error' });
    if (!e.status) console.error(e);
  }
}).listen(PORT, () => console.log(`🐢 Carapace running at http://localhost:${PORT}  (${species.length} species)`));
