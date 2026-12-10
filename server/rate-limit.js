// anonymous rate limiting for the node server: ips are hashed with a salt thats random per
// process and never stored raw, hits are kept in memory

import { createHash, randomBytes } from 'node:crypto';

const SWEEP_EVERY = 10 * 60_000;
const FORGET_AFTER = 24 * 60 * 60_000; // longest limit window

export function clientIp(req) {
  return req.headers['x-forwarded-for']?.split(',')[0].trim() || req.socket.remoteAddress || '';
}

export function createIpHasher() {
  const salt = randomBytes(16).toString('hex');
  return (ip) => createHash('sha256').update(salt + ip).digest('hex').slice(0, 16);
}

// sliding window limiter: limited(key, max, windowMs) is true once key hit max in the window
export function createRateLimiter() {
  const hits = new Map();
  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [key, times] of hits) if (!times.some((t) => now - t < FORGET_AFTER)) hits.delete(key);
  }, SWEEP_EVERY);
  sweep.unref();

  return function limited(key, max, windowMs) {
    const now = Date.now();
    const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);
    const blocked = recent.length >= max;
    if (!blocked) recent.push(now);
    hits.set(key, recent);
    return blocked;
  };
}
