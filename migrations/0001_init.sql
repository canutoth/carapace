-- the whole schema. d1 applies it with `wrangler d1 migrations apply`, the node server runs it on
-- every start, so every statement has to be safe to run twice

CREATE TABLE IF NOT EXISTS comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  species TEXT NOT NULL,
  name TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  ip_hash TEXT,
  reports INTEGER NOT NULL DEFAULT 0,
  hidden INTEGER NOT NULL DEFAULT 0,
  hue INTEGER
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

-- rate limit hits, only used on cloudflare where theres no single long lived process to keep them in memory
CREATE TABLE IF NOT EXISTS hits (key TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS hits_key ON hits(key, at);
