-- Run as one D1 migration / batch. Reinsert the original IDs into paid_orders
-- before commit so paid_generations.order_id stays valid. Renaming a replacement
-- table after DROP would not resolve SQLite's deferred foreign key checks.
PRAGMA defer_foreign_keys = ON;
CREATE TABLE paid_orders_v4 AS SELECT * FROM paid_orders;
DROP TABLE paid_orders;

CREATE TABLE paid_orders (
  id TEXT PRIMARY KEY,
  guest_id TEXT NOT NULL REFERENCES paid_guests(id),
  request_id TEXT NOT NULL,
  checkout_id TEXT UNIQUE,
  checkout_url TEXT,
  price_id TEXT NOT NULL,
  amount INTEGER NOT NULL,
  currency TEXT NOT NULL CHECK(currency = 'usd'),
  credits INTEGER NOT NULL,
  livemode INTEGER NOT NULL CHECK(livemode IN (0,1)),
  status TEXT NOT NULL CHECK(status IN ('creating','pending','paid','expired','failed')),
  created_at INTEGER NOT NULL,
  paid_at INTEGER,
  payment_intent_id TEXT,
  refund_amount INTEGER NOT NULL DEFAULT 0,
  refund_checked_at INTEGER NOT NULL DEFAULT 0,
  UNIQUE(guest_id,request_id),
  CONSTRAINT paid_orders_pack CHECK(
    (amount = 990 AND credits = 6) OR
    (amount = 2990 AND credits = 30) OR
    (amount = 4990 AND credits = 75)
  )
);

INSERT INTO paid_orders SELECT * FROM paid_orders_v4;
CREATE INDEX paid_orders_guest ON paid_orders(guest_id,status);
CREATE INDEX paid_orders_payment_intent ON paid_orders(payment_intent_id);
DROP TABLE paid_orders_v4;
