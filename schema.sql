-- Nikon LUT Hub - Cloudflare D1 (SQLite) Schema
-- Paste and execute this in Cloudflare Dashboard -> Workers & Pages -> D1 -> z5-lut-db -> Console

CREATE TABLE IF NOT EXISTS luts (
  id TEXT PRIMARY KEY,
  zh TEXT NOT NULL,
  en TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'film',
  desc TEXT DEFAULT '',
  license TEXT NOT NULL DEFAULT 'CC BY 4.0',
  author TEXT NOT NULL DEFAULT 'Z5 摄影师',
  source_ext TEXT NOT NULL DEFAULT 'CUBE',
  source_name TEXT NOT NULL,
  source_key TEXT NOT NULL,
  l84_key TEXT NOT NULL,
  source_size INTEGER NOT NULL DEFAULT 0,
  l84_size INTEGER NOT NULL DEFAULT 0,
  table_b64 TEXT NOT NULL,
  likes INTEGER NOT NULL DEFAULT 0,
  downloads INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS seed_stats (
  lut_id TEXT PRIMARY KEY,
  likes_delta INTEGER NOT NULL DEFAULT 0,
  downloads_delta INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS lut_likes (
  lut_id TEXT NOT NULL,
  client_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (lut_id, client_id)
);

CREATE INDEX IF NOT EXISTS idx_luts_downloads ON luts(downloads DESC);
CREATE INDEX IF NOT EXISTS idx_luts_likes ON luts(likes DESC);
CREATE INDEX IF NOT EXISTS idx_luts_created ON luts(created_at DESC);

-- Idempotent addition for combined submissions. Existing records stay unchanged.
CREATE TABLE IF NOT EXISTS lut_formats (
  lut_id TEXT PRIMARY KEY,
  yf4_digest TEXT NOT NULL UNIQUE,
  payload_hash TEXT NOT NULL UNIQUE,
  table_hash TEXT NOT NULL UNIQUE
);
