-- Guide §20.2/§29.2: carry the coupon context from the hold to the atomic
-- confirmation so the confirmed appointment records coupon_id + discount_amount
-- (minor units) and redemption can run inside the confirm transaction.
ALTER TABLE "appointment_holds"
  ADD COLUMN IF NOT EXISTS coupon_id UUID,
  ADD COLUMN IF NOT EXISTS discount_amount INTEGER NOT NULL DEFAULT 0;
