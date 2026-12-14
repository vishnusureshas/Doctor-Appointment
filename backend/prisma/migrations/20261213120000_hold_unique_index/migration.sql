-- One ACTIVE hold per (doctor, clinic, date, start_time).
--
-- app/bookings are protected by the clinic-scoped partial unique index on
-- appointments, but the hold table had only a non-unique index. Two concurrent
-- checkouts could therefore create two holds for the same slot; both payments
-- could be captured and only the second appointment INSERT would fail. This
-- index closes that race at the database level (the advisory lock in the
-- booking service is the first line of defence).
--
-- COALESCE maps a NULL clinic_id to a sentinel UUID so clinic-less (legacy)
-- holds still collide correctly.

-- 1. Release duplicate active holds left over from before this constraint.
WITH ranked AS (
  SELECT
    id,
    ROW_NUMBER() OVER (
      PARTITION BY doctor_id, COALESCE(clinic_id, '00000000-0000-0000-0000-000000000000'::uuid), appointment_date, start_time
      ORDER BY created_at ASC, id ASC
    ) AS rn
  FROM "appointment_holds"
  WHERE "status" = 'ACTIVE'
)
UPDATE "appointment_holds" h
SET "status" = 'EXPIRED'
FROM ranked r
WHERE h."id" = r."id" AND r.rn > 1;

-- 2. Expire stale holds so the unique index does not hold a freed slot.
UPDATE "appointment_holds"
SET "status" = 'EXPIRED'
WHERE "status" = 'ACTIVE' AND "hold_expires_at" < now();

-- 3. Enforce uniqueness for active holds.
CREATE UNIQUE INDEX IF NOT EXISTS "uniq_active_hold"
ON "appointment_holds" (
  "doctor_id",
  COALESCE("clinic_id", '00000000-0000-0000-0000-000000000000'::uuid),
  "appointment_date",
  "start_time"
)
WHERE "status" = 'ACTIVE';
