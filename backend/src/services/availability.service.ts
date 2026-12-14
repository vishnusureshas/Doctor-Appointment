import { prisma } from '../config/prisma';
import type { Prisma } from '@prisma/client';
import { AppError, Errors } from '../utils/errors';
import { generateSlots } from '../utils/slots';
import { zonedToUtc } from '../utils/timezone';

// Availability engine (guide §19 / §53): produce bookable slots from the
// schedule, then subtract leave, blocks, holds, and existing bookings.
//
// A doctor's schedule comes from one of two sources:
//   - clinicId supplied  -> ClinicSchedule rows for that doctor + clinic (§53)
//   - clinicId omitted   -> legacy weekly DoctorAvailability rows (§18)
//
// Holds and bookings are compared as real instants (using each record's own
// timezone) so a doctor can never be double-booked at two clinics at the same
// instant, even though the DB unique index is clinic-scoped. Comparing raw
// "HH:mm" strings was wrong across timezones.

const DAY_MAP = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'] as const;

// PrismaClient and Prisma.TransactionClient both expose the model delegates we
// need; accepting either lets callers run the whole check inside a booking
// transaction (same connection, under an advisory lock).
type Db = Prisma.TransactionClient | typeof prisma;

interface ScheduleWindow {
  startTime: string;
  endTime: string;
  slotDuration: number;
  breakStart?: string | null;
  breakEnd?: string | null;
  timezone: string;
}

interface InstantInterval {
  start: Date;
  end: Date;
}

const dayOfWeek = (date: string) => DAY_MAP[new Date(`${date}T00:00:00Z`).getUTCDay()];

const breaksOf = (av: ScheduleWindow) =>
  av.breakStart && av.breakEnd ? [{ start: av.breakStart, end: av.breakEnd }] : [];

// Wall-clock slot -> real UTC instant. A slot ending before it starts (only
// possible for schedules that cross midnight) is treated as ending next day.
function toInstant(date: string, start: string, end: string, timezone: string): InstantInterval {
  const startInstant = zonedToUtc(date, start, timezone);
  let endInstant = zonedToUtc(date, end, timezone);
  if (endInstant <= startInstant) endInstant = new Date(endInstant.getTime() + 24 * 60 * 60 * 1000);
  return { start: startInstant, end: endInstant };
}

const overlaps = (a: InstantInterval, b: InstantInterval) => a.start < b.end && a.end > b.start;

async function loadSchedules(
  db: Db,
  doctorId: string,
  date: string,
  clinicId?: string,
): Promise<ScheduleWindow[]> {
  const day = dayOfWeek(date);
  if (clinicId) {
    const clinic = await db.clinic.findUnique({ where: { id: clinicId } });
    if (!clinic) throw Errors.notFound('Clinic');
    if (!clinic.isActive) throw new AppError(422, 'CLINIC_INACTIVE', 'Clinic is not active');
    const assigned = await db.doctorClinic.findUnique({
      where: { doctorId_clinicId: { doctorId, clinicId } },
    });
    if (!assigned) {
      throw new AppError(422, 'CLINIC_NOT_ASSIGNED', 'Doctor is not assigned to this clinic');
    }
    const rows = await db.clinicSchedule.findMany({
      where: { doctorId, clinicId, dayOfWeek: day as never },
    });
    return rows.map((r) => ({
      startTime: r.startTime,
      endTime: r.endTime,
      slotDuration: r.slotDuration,
      timezone: clinic.timezone,
    }));
  }

  const rows = await db.doctorAvailability.findMany({
    where: { doctorId, dayOfWeek: day as never, isActive: true },
  });
  return rows.map((r) => ({
    startTime: r.startTime,
    endTime: r.endTime,
    slotDuration: r.slotDuration,
    breakStart: r.breakStart,
    breakEnd: r.breakEnd,
    timezone: r.timezone,
  }));
}

export const availabilityService = {
  async getBookableSlots(
    doctorId: string,
    date: string,
    consultationType: string,
    clinicId?: string,
    db: Db = prisma,
  ) {
    const doctor = await db.doctor.findUnique({ where: { id: doctorId } });
    if (!doctor || doctor.deletedAt) throw Errors.notFound('Doctor');
    if (!doctor.isActive) throw Errors.notFound('Doctor');
    if (doctor.verificationStatus !== 'VERIFIED') throw Errors.doctorNotVerified();
    if (!doctor.consultationTypes.includes(consultationType as never)) {
      throw new AppError(
        422,
        'CONSULTATION_TYPE_UNSUPPORTED',
        'Doctor does not support this consultation type',
      );
    }

    const schedules = await loadSchedules(db, doctorId, date, clinicId);

    const [leaves, blocks, holds, booked] = await Promise.all([
      db.doctorLeave.findMany({
        where: {
          doctorId,
          status: 'APPROVED',
          leaveStart: { lte: new Date(`${date}T23:59:59Z`) },
          leaveEnd: { gte: new Date(`${date}T00:00:00Z`) },
        },
      }),
      db.doctorBlockedSlot.findMany({ where: { doctorId, blockDate: new Date(date) } }),
      db.appointmentHold.findMany({
        where: {
          doctorId,
          appointmentDate: new Date(date),
          status: 'ACTIVE',
          holdExpiresAt: { gt: new Date() },
        },
      }),
      db.appointment.findMany({
        where: {
          doctorId,
          appointmentDate: new Date(date),
          status: { in: ['PENDING_PAYMENT', 'CONFIRMED'] },
        },
      }),
    ]);

    if (leaves.length > 0) return []; // doctor on leave -> no slots

    const now = new Date();
    const taken: InstantInterval[] = [...holds, ...booked].map((x) =>
      toInstant(x.appointmentDate.toISOString().slice(0, 10), x.startTime, x.endTime, x.timezone),
    );
    const result = new Set<string>();

    for (const av of schedules) {
      const slots = generateSlots(av.startTime, av.endTime, av.slotDuration, breaksOf(av));

      for (const s of slots) {
        // remove blocked windows overlapping this slot
        const blocked = blocks.some((b) => s.start < b.endTime && s.end > b.startTime);
        if (blocked) continue;

        // remove held / booked slots by real instant (doctor-wide, all clinics)
        const slot = toInstant(date, s.start, s.end, av.timezone);
        if (taken.some((t) => overlaps(slot, t))) continue;

        // remove expired (past) slots in the schedule's timezone
        if (slot.start <= now) continue;

        result.add(s.start);
      }
    }

    return [...result].sort();
  },

  // Resolve the concrete window (end time + duration + timezone) for a slot
  // that the availability check has already accepted. Used to store an
  // endTime that matches the doctor's real slot length instead of the global
  // default. Runs on the same client as the caller when supplied.
  async resolveSlotWindow(
    doctorId: string,
    date: string,
    startTime: string,
    clinicId?: string,
    db: Db = prisma,
  ) {
    const schedules = await loadSchedules(db, doctorId, date, clinicId);
    for (const av of schedules) {
      const slot = generateSlots(av.startTime, av.endTime, av.slotDuration, breaksOf(av)).find(
        (s) => s.start === startTime,
      );
      if (slot) {
        return { endTime: slot.end, slotDuration: av.slotDuration, timezone: av.timezone };
      }
    }
    throw Errors.slotUnavailable();
  },
};
