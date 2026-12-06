-- Guide §21: keep the internal hold-linked order id while storing the
-- provider order id used for checkout and webhook reconciliation.
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "gateway_order_id" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "payments_gateway_order_id_key"
  ON "payments" ("gateway_order_id");
