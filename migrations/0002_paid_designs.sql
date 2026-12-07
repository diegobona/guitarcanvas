CREATE TABLE IF NOT EXISTS paid_guests (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS paid_orders (
  id TEXT PRIMARY KEY,
  guest_id TEXT NOT NULL REFERENCES paid_guests(id),
  request_id TEXT NOT NULL,
  checkout_id TEXT UNIQUE,
  checkout_url TEXT,
  price_id TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK(amount = 990),
  currency TEXT NOT NULL CHECK(currency = 'usd'),
  credits INTEGER NOT NULL CHECK(credits = 6),
  livemode INTEGER NOT NULL CHECK(livemode IN (0,1)),
  status TEXT NOT NULL CHECK(status IN ('creating','pending','paid','expired','failed')),
  created_at INTEGER NOT NULL,
  paid_at INTEGER,
  UNIQUE(guest_id,request_id)
);
CREATE INDEX IF NOT EXISTS paid_orders_guest ON paid_orders(guest_id,status);
CREATE TABLE IF NOT EXISTS paid_generations (
  id TEXT PRIMARY KEY,
  guest_id TEXT NOT NULL REFERENCES paid_guests(id),
  request_id TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  prompt TEXT NOT NULL,
  style TEXT NOT NULL,
  source_id TEXT,
  status TEXT NOT NULL CHECK(status IN ('pending','complete','failed')),
  image_key TEXT,
  error TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE(guest_id,request_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS paid_one_pending ON paid_generations(guest_id) WHERE status='pending';
CREATE INDEX IF NOT EXISTS paid_generations_guest ON paid_generations(guest_id,created_at);
CREATE TABLE IF NOT EXISTS paid_daily_attempts (day TEXT PRIMARY KEY, attempts INTEGER NOT NULL);
