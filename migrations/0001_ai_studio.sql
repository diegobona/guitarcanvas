CREATE TABLE IF NOT EXISTS ai_sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  visitor_key TEXT NOT NULL UNIQUE,
  prompt TEXT NOT NULL,
  style TEXT NOT NULL,
  reference_key TEXT,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ai_session_expiry ON ai_sessions(expires_at);
CREATE TABLE IF NOT EXISTS ai_designs (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES ai_sessions(id) ON DELETE CASCADE,
  slot INTEGER NOT NULL CHECK (slot BETWEEN 0 AND 3),
  status TEXT NOT NULL CHECK (status IN ('pending', 'complete', 'failed')),
  attempts INTEGER NOT NULL DEFAULT 1,
  source_id TEXT,
  instruction TEXT,
  image_key TEXT,
  error TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE(session_id, slot)
);
CREATE UNIQUE INDEX IF NOT EXISTS ai_one_pending_per_session ON ai_designs(session_id) WHERE status = 'pending';
CREATE TABLE IF NOT EXISTS ai_daily_usage (
  day TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL DEFAULT 0
);
