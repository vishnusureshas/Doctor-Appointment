-- One active booking per (doctor, date, start_time).
-- Cancelled / expired / rescheduled rows are excluded so the slot frees up.
CREATE UNIQUE INDEX IF NOT EXISTS uniq_active_booking
ON appointments (doctor_id, appointment_date, start_time)
WHERE status IN ('PENDING_PAYMENT', 'CONFIRMED');
