ALTER TABLE paid_orders ADD COLUMN payment_intent_id TEXT;
ALTER TABLE paid_orders ADD COLUMN refund_amount INTEGER NOT NULL DEFAULT 0;
ALTER TABLE paid_orders ADD COLUMN refund_checked_at INTEGER NOT NULL DEFAULT 0;
CREATE INDEX paid_orders_payment_intent ON paid_orders(payment_intent_id);
ALTER TABLE paid_generations ADD COLUMN order_id TEXT REFERENCES paid_orders(id);
CREATE INDEX paid_generations_order ON paid_generations(order_id,status);

-- Attribute historical usage to purchased packs in purchase order.
WITH ranked AS (
  SELECT id,guest_id,ROW_NUMBER() OVER(PARTITION BY guest_id ORDER BY created_at,id) AS n
  FROM paid_generations WHERE status IN ('complete','pending')
), packs AS (
  SELECT id,guest_id,credits,SUM(credits) OVER(PARTITION BY guest_id ORDER BY created_at,id) AS ending
  FROM paid_orders WHERE status='paid'
)
UPDATE paid_generations SET order_id=(
  SELECT packs.id FROM ranked JOIN packs ON packs.guest_id=ranked.guest_id
  WHERE ranked.id=paid_generations.id AND ranked.n>packs.ending-packs.credits AND ranked.n<=packs.ending
) WHERE status IN ('complete','pending');
