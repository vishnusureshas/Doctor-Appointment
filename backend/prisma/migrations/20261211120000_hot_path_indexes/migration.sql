-- Hot-path indexes identified in the backend performance audit.
--
-- 1) Foreign keys used by cascade deletes and detail lookups. PostgreSQL does
--    not index FK columns automatically, so ON DELETE CASCADE previously had
--    to scan the child table for every parent deletion.
-- 2) Expiry columns scanned by the periodic cleanup job (holdCleanup).
-- 3) Trigram indexes for the remaining ILIKE columns in doctor search: the
--    existing migration covered full_name/clinic_name but not clinic_address
--    or bio, which are also filtered with `contains` (case-insensitive).

CREATE INDEX IF NOT EXISTS refresh_sessions_expires_at_idx
  ON refresh_sessions (expires_at);
CREATE INDEX IF NOT EXISTS password_reset_tokens_expires_at_idx
  ON password_reset_tokens (expires_at);
CREATE INDEX IF NOT EXISTS email_verification_tokens_expires_at_idx
  ON email_verification_tokens (expires_at);

CREATE INDEX IF NOT EXISTS refunds_appointment_id_idx
  ON refunds (appointment_id);
CREATE INDEX IF NOT EXISTS doctor_earnings_appointment_id_idx
  ON doctor_earnings (appointment_id);
CREATE INDEX IF NOT EXISTS prescription_items_prescription_id_idx
  ON prescription_items (prescription_id);
CREATE INDEX IF NOT EXISTS medical_records_appointment_id_idx
  ON medical_records (appointment_id);
CREATE INDEX IF NOT EXISTS medical_records_doctor_id_idx
  ON medical_records (doctor_id);
CREATE INDEX IF NOT EXISTS reviews_patient_id_idx
  ON reviews (patient_id);
CREATE INDEX IF NOT EXISTS complaints_created_by_idx
  ON complaints (created_by);
CREATE INDEX IF NOT EXISTS complaints_appointment_id_idx
  ON complaints (appointment_id);
CREATE INDEX IF NOT EXISTS notification_deliveries_notification_id_idx
  ON notification_deliveries (notification_id);
CREATE INDEX IF NOT EXISTS coupon_redemptions_user_id_idx
  ON coupon_redemptions (user_id);
CREATE INDEX IF NOT EXISTS coupon_redemptions_appointment_id_idx
  ON coupon_redemptions (appointment_id);
CREATE INDEX IF NOT EXISTS admin_users_role_id_idx
  ON admin_users (role_id);
CREATE INDEX IF NOT EXISTS role_permissions_permission_id_idx
  ON role_permissions (permission_id);

CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS idx_doctors_address_trgm
  ON doctors USING gin (clinic_address gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_doctors_bio_trgm
  ON doctors USING gin (bio gin_trgm_ops);
