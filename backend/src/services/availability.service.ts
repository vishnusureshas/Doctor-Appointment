import { prisma } from '../config/prisma';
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
// Holds and bookings are always considered across the whole doctor (not just
// the requested clinic) so a doctor can never be double-booked at two clinics
// at the same instant, even though the DB unique index is clinic-scoped.

const DAY_MAP = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'] as const;

interface ScheduleWindow {
  startTime: string;
  endTime: string;
  slotDuration: number;
  breakStart?: string | null;
  breakEnd?: string | null;
  timezone: string;
}

export const availabilityService = {
  async getBookableSlots(
    doctorId: string,
    date: string,
    consultationType: string,
    clinicId?: string,
  ) {
    const doctor = await prisma.doctor.findUnique({ where: { id: doctorId } });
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

    const day = DAY_MAP[new Date(`${date}T00:00:00Z`).getUTCDay()];

    let schedules: ScheduleWindow[];
    if (clinicId) {
      const clinic = await prisma.clinic.findUnique({ where: { id: clinicId } });
      if (!clinic) throw Errors.notFound('Clinic');
      if (!clinic.isActive) {
        throw new AppError(422, 'CLINIC_INACTIVE', 'Clinic is not active');
      }
      const assigned = await prisma.doctorClinic.findUnique({
        where: { doctorId_clinicId: { doctorId, clinicId } },
      });
      if (!assigned) {
        throw new AppError(422, 'CLINIC_NOT_ASSIGNED', 'Doctor is not assigned to this clinic');
      }
      const rows = await prisma.clinicSchedule.findMany({
        where: { doctorId, clinicId, dayOfWeek: day as never },
      });
      schedules = rows.map((r) => ({
        startTime: r.startTime,
        endTime: r.endTime,
        slotDuration: r.slotDuration,
        timezone: clinic.timezone,
      }));
    } else {
      const rows = await prisma.doctorAvailability.findMany({
        where: { doctorId, dayOfWeek: day as never, isActive: true },
      });
      schedules = rows.map((r) => ({
        startTime: r.startTime,
        endTime: r.endTime,
        slotDuration: r.slotDuration,
        breakStart: r.breakStart,
        breakEnd: r.breakEnd,
        timezone: r.timezone,
      }));
    }

    const [leaves, blocks, holds, booked] = await Promise.all([
      prisma.doctorLeave.findMany({
        where: {
          doctorId,
          status: 'APPROVED',
          leaveStart: { lte: new Date(`${date}T23:59:59Z`) },
          leaveEnd: { gte: new Date(`${date}T00:00:00Z`) },
        },
      }),
      prisma.doctorBlockedSlot.findMany({ where: { doctorId, blockDate: new Date(date) } }),
      prisma.appointmentHold.findMany({
        where: {
          doctorId,
          appointmentDate: new Date(date),
          status: 'ACTIVE',
          holdExpiresAt: { gt: new Date() },
        },
      }),
      prisma.appointment.findMany({
        where: {
          doctorId,
          appointmentDate: new Date(date),
          status: { in: ['PENDING_PAYMENT', 'CONFIRMED'] },
        },
      }),
    ]);

    if (leaves.length > 0) return []; // doctor on leave -> no slots

    const now = new Date();
    const result = new Set<string>();

    for (const av of schedules) {
      const breaks =
        av.breakStart && av.breakEnd ? [{ start: av.breakStart, end: av.breakEnd }] : [];
      const slots = generateSlots(av.startTime, av.endTime, av.slotDuration, breaks);

      for (const s of slots) {
        // remove blocked windows overlapping this slot
        const blocked = blocks.some((b) => s.start < b.endTime && s.end > b.startTime);
        if (blocked) continue;

        // remove held / booked slots (doctor-wide, across all clinics)
        const taken = [...holds, ...booked].some((x) => x.startTime === s.start);
        if (taken) continue;

        // remove expired (past) slots in the schedule's timezone
        const slotInstant = zonedToUtc(date, s.start, av.timezone);
        if (slotInstant <= now) continue;

        result.add(s.start);
      }
    }

    return [...result].sort();
  },
};
