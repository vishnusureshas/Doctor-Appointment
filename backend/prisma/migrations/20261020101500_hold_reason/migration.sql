-- Carry the patient-supplied appointment reason through the payment hold so
-- it can be copied onto the confirmed appointment.
ALTER TABLE "appointment_holds" ADD COLUMN "reason" TEXT;
