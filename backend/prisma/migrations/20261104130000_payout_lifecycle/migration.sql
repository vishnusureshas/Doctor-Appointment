-- Guide §30: track payout account and gateway reconciliation without
-- recalculating earning rows. Manual payouts remain supported.
ALTER TABLE "doctors" ADD COLUMN IF NOT EXISTS "payout_fund_account_id" TEXT;

ALTER TABLE "doctor_earnings" ADD COLUMN IF NOT EXISTS "payout_reference" TEXT;
ALTER TABLE "doctor_earnings" ADD COLUMN IF NOT EXISTS "payout_gateway_id" TEXT;
ALTER TABLE "doctor_earnings" ADD COLUMN IF NOT EXISTS "payout_error" TEXT;
ALTER TABLE "doctor_earnings" ADD COLUMN IF NOT EXISTS "payout_attempted_at" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "doctor_earnings_payout_reference_idx"
  ON "doctor_earnings" ("payout_reference");
