// http plumbing: json responses, body parsing and static files (gzip + 304s)

import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname, normalize, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import { HttpError } from './errors.js';

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
};
const REVALIDATE = /\.(html|js|css|json)$/; // code + data: no-cache, cheap 304s
const COMPRESSIBLE = /\.(html|js|css|json|svg)$/;
const IMAGE_MAX_AGE = 86400;

// objects go out as json, anything else as plain text
export function send(res, status, body, headers = {}) {
  const isJson = typeof body === 'object' && !Buffer.isBuffer(body);
  res.writeHead(status, { 'Content-Type': isJson ? MIME['.json'] : 'text/plain; charset=utf-8', ...headers });
  res.end(isJson ? JSON.stringify(body) : body);
}

export function readJson(req, limit = 16_384) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new HttpError(413, 'Payload too large'));
        req.destroy();
      } else chunks.push(chunk);
    });
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch { reject(new HttpError(400, 'Invalid JSON')); }
    });
    req.on('error', reject);
  });
}

// serves files from `root`, falls back to index.html for extensionless paths (spa routes)
export function createStaticHandler(root) {
  const gzCache = new Map(); // text assets gzipped once and kept (species.json 860 KB -> ~215 KB)

  function serveFile(req, res, file) {
    const ext = extname(file);
    const mtime = statSync(file).mtimeMs;
    const mtimeSecs = Math.floor(mtime / 1000) * 1000; // http dates have 1s resolution
    // code and data revalidate on every load so a deploy never leaves a visitor running an old
    // model.js against a new server, images and fonts can be cached for a day
    const headers = {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Last-Modified': new Date(mtimeSecs).toUTCString(),
      Vary: 'Accept-Encoding',
      'Cache-Control': REVALIDATE.test(ext) ? 'no-cache' : `public, max-age=${IMAGE_MAX_AGE}`,
    };
    const since = Date.parse(req.headers['if-modified-since'] || '');
    if (since && since >= mtimeSecs) {
      res.writeHead(304, headers);
      return res.end();
    }
    const head = req.method === 'HEAD';
    if (COMPRESSIBLE.test(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
      let hit = gzCache.get(file);
      if (!hit || hit.mtime !== mtime) {
        hit = { mtime, body: gzipSync(readFileSync(file)) };
        gzCache.set(file, hit);
      }
      res.writeHead(200, { ...headers, 'Content-Encoding': 'gzip' });
      return res.end(head ? undefined : hit.body);
    }
    res.writeHead(200, headers);
    res.end(head ? undefined : readFileSync(file));
  }

  return function serveStatic(req, res, url) {
    let path;
    try { path = decodeURIComponent(url.pathname); } catch { return send(res, 400, 'Bad request'); }
    if (path === '/') path = '/index.html';
    if (/\/[._][^/]*$/.test(path)) return send(res, 404, 'Not found'); // dotfiles and cloudflare config like _headers
    const file = normalize(join(root, path));
    if (!file.startsWith(root + sep)) return send(res, 403, 'Forbidden');
    if (existsSync(file) && statSync(file).isFile()) return serveFile(req, res, file);
    if (extname(path)) return send(res, 404, 'Not found'); // missing asset
    return serveFile(req, res, join(root, 'index.html'));
  };
}
