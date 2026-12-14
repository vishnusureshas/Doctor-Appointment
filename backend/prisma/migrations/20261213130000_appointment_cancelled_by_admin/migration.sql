-- Admin cancellations need their own terminal status (guide §32.2 / doc §21).
ALTER TYPE "AppointmentStatus" ADD VALUE IF NOT EXISTS 'CANCELLED_BY_ADMIN';
