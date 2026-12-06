-- Multiple clinics / locations (Phase 2 — backend-integration-guide.md §53)
--
-- Adds the Clinic, DoctorClinic and ClinicSchedule models, links appointments
-- and appointment holds to a clinic, and makes the double-booking partial
-- unique index clinic-aware.
--
-- NOTE: the doctors trigram/FTS objects created by the raw search migration
-- (20261017090000_search_performance) are intentionally left untouched.

-- CreateTable
CREATE TABLE "clinics" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT,
    "city" TEXT,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "clinics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "doctor_clinics" (
    "id" UUID NOT NULL,
    "doctor_id" UUID NOT NULL,
    "clinic_id" UUID NOT NULL,

    CONSTRAINT "doctor_clinics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clinic_schedules" (
    "id" UUID NOT NULL,
    "clinic_id" UUID NOT NULL,
    "doctor_id" UUID NOT NULL,
    "day_of_week" "DayOfWeek" NOT NULL,
    "start_time" TEXT NOT NULL,
    "end_time" TEXT NOT NULL,
    "slot_duration" INTEGER NOT NULL DEFAULT 20,

    CONSTRAINT "clinic_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "clinics_is_active_idx" ON "clinics"("is_active");

-- CreateIndex
CREATE INDEX "doctor_clinics_clinic_id_idx" ON "doctor_clinics"("clinic_id");

-- CreateIndex
CREATE UNIQUE INDEX "doctor_clinics_doctor_id_clinic_id_key" ON "doctor_clinics"("doctor_id", "clinic_id");

-- CreateIndex
CREATE INDEX "clinic_schedules_doctor_id_clinic_id_day_of_week_idx" ON "clinic_schedules"("doctor_id", "clinic_id", "day_of_week");

-- AlterTable
ALTER TABLE "appointment_holds" ADD COLUMN "clinic_id" UUID;

-- AlterTable
ALTER TABLE "appointments" ADD COLUMN "clinic_id" UUID;

-- CreateIndex
CREATE INDEX "appointment_holds_clinic_id_appointment_date_idx" ON "appointment_holds"("clinic_id", "appointment_date");

-- CreateIndex
CREATE INDEX "appointments_clinic_id_appointment_date_idx" ON "appointments"("clinic_id", "appointment_date");

-- AddForeignKey
ALTER TABLE "doctor_clinics" ADD CONSTRAINT "doctor_clinics_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "doctors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "doctor_clinics" ADD CONSTRAINT "doctor_clinics_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinic_schedules" ADD CONSTRAINT "clinic_schedules_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinic_schedules" ADD CONSTRAINT "clinic_schedules_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "doctors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointment_holds" ADD CONSTRAINT "appointment_holds_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinics"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinics"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Double-booking guarantee (guide §10.2 / §53): make the partial unique index
-- clinic-aware. COALESCE maps the nullable clinic_id to a sentinel UUID so
-- legacy clinic-less bookings still collide on (doctor, date, start) — a plain
-- unique index would treat every NULL as distinct and silently allow double
-- bookings for the no-clinic path.
DROP INDEX IF EXISTS "uniq_active_booking";
CREATE UNIQUE INDEX "uniq_active_booking"
ON "appointments" ("doctor_id", COALESCE("clinic_id", '00000000-0000-0000-0000-000000000000'::uuid), "appointment_date", "start_time")
WHERE "status" IN ('PENDING_PAYMENT', 'CONFIRMED');
