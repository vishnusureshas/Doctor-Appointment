import { prisma } from '../config/prisma';
import { AppError, Errors } from '../utils/errors';
import { getSetting } from './settings.service';
import type { z } from 'zod';
import type {
  createAvailabilitySchema,
  updateAvailabilitySchema,
  createLeaveSchema,
  createBlockedSlotSchema,
} from '../validators/schedule.schema';

type CreateAvailabilityInput = z.infer<typeof createAvailabilitySchema>;
type UpdateAvailabilityInput = z.infer<typeof updateAvailabilitySchema>;
type CreateLeaveInput = z.infer<typeof createLeaveSchema>;
type CreateBlockedSlotInput = z.infer<typeof createBlockedSlotSchema>;

const overlaps = (aStart: string, aEnd: string, bStart: string, bEnd: string) =>
  aStart < bEnd && aEnd > bStart;

export const scheduleService = {
  // ---------- WEEKLY AVAILABILITY (§18.1) ----------

  listAvailability(doctorId: string) {
    return prisma.doctorAvailability.findMany({
      where: { doctorId },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    });
  },

  async createAvailability(doctorId: string, input: CreateAvailabilityInput) {
    // Prevent overlapping rows for the same doctor + day.
    const sameDay = await prisma.doctorAvailability.findMany({
      where: { doctorId, dayOfWeek: input.dayOfWeek, isActive: true },
    });
    const conflict = sameDay.some((row) =>
      overlaps(input.startTime, input.endTime, row.startTime, row.endTime),
    );
    if (conflict) {
      throw new AppError(409, 'AVAILABILITY_CONFLICT', 'Overlaps an existing availability window');
    }
    return prisma.doctorAvailability.create({
      data: {
        doctorId,
        dayOfWeek: input.dayOfWeek,
        startTime: input.startTime,
        endTime: input.endTime,
        breakStart: input.breakStart,
        breakEnd: input.breakEnd,
        slotDuration: input.slotDuration,
        timezone: input.timezone,
        isActive: input.isActive,
      },
    });
  },

  async assertOwnAvailability(doctorId: string, id: string) {
    const row = await prisma.doctorAvailability.findUnique({ where: { id } });
    if (!row || row.doctorId !== doctorId) throw Errors.notFound('Availability');
    return row;
  },

  async updateAvailability(doctorId: string, id: string, input: UpdateAvailabilityInput) {
    const current = await this.assertOwnAvailability(doctorId, id);
    const touchesWindow = Boolean(input.startTime || input.endTime || input.dayOfWeek);
    if (touchesWindow || input.isActive === true) {
      const day = input.dayOfWeek ?? current.dayOfWeek;
      const start = input.startTime ?? current.startTime;
      const end = input.endTime ?? current.endTime;
      if (start >= end) {
        throw Errors.validation([
          { path: ['endTime'], message: 'startTime must be before endTime' },
        ]);
      }
      const sameDay = await prisma.doctorAvailability.findMany({
        where: { doctorId, dayOfWeek: day, isActive: true, id: { not: id } },
      });
      const conflict = sameDay.some((row) => overlaps(start, end, row.startTime, row.endTime));
      if (conflict) {
        throw new AppError(409, 'AVAILABILITY_CONFLICT', 'Overlaps an existing availability window');
      }
    }
    return prisma.doctorAvailability.update({ where: { id }, data: { ...input } });
  },

  async deleteAvailability(doctorId: string, id: string) {
    await this.assertOwnAvailability(doctorId, id);
    await prisma.doctorAvailability.delete({ where: { id } });
  },

  // ---------- LEAVES (§18.2) ----------

  listLeaves(doctorId: string) {
    return prisma.doctorLeave.findMany({
      where: { doctorId },
      orderBy: { leaveStart: 'desc' },
    });
  },

  async createLeave(doctorId: string, input: CreateLeaveInput) {
    const policy = await getSetting<string>('leave_policy', 'PREVENT');
    const leaveStart = new Date(input.leaveStart);
    const leaveEnd = new Date(input.leaveEnd);

    const overlapping = await prisma.appointment.findMany({
      where: {
        doctorId,
        status: { in: ['CONFIRMED', 'PENDING_PAYMENT'] },
        appointmentDate: { gte: leaveStart, lte: leaveEnd },
      },
      select: { id: true, patientId: true, appointmentDate: true, startTime: true },
    });

    if (overlapping.length > 0 && policy === 'PREVENT') {
      throw new AppError(
        409,
        'LEAVE_CONFLICT',
        'Existing appointments overlap this leave period',
      );
    }

    return prisma.$transaction(async (tx) => {
      const leave = await tx.doctorLeave.create({
        data: {
          doctorId,
          leaveStart,
          leaveEnd,
          reason: input.reason,
          affectsBooked: overlapping.length > 0,
        },
      });
      // AUTO_FLAG (Option B): appointments are left as-is but flagged via
      // affectsBooked; notifications are enqueued by the caller (§31 jobs).
      return { leave, affectedAppointments: overlapping };
    });
  },

  async deleteLeave(doctorId: string, id: string) {
    const row = await prisma.doctorLeave.findUnique({ where: { id } });
    if (!row || row.doctorId !== doctorId) throw Errors.notFound('Leave');
    await prisma.doctorLeave.delete({ where: { id } });
  },

  // ---------- BLOCKED SLOTS (§18.3) ----------

  listBlockedSlots(doctorId: string, date?: string) {
    return prisma.doctorBlockedSlot.findMany({
      where: { doctorId, ...(date ? { blockDate: new Date(date) } : {}) },
      orderBy: [{ blockDate: 'asc' }, { startTime: 'asc' }],
    });
  },

  async createBlockedSlot(doctorId: string, input: CreateBlockedSlotInput) {
    const blockDate = new Date(input.blockDate);
    const existing = await prisma.doctorBlockedSlot.findMany({
      where: { doctorId, blockDate },
    });
    const conflict = existing.some((row) =>
      overlaps(input.startTime, input.endTime, row.startTime, row.endTime),
    );
    if (conflict) {
      throw new AppError(409, 'BLOCK_CONFLICT', 'Overlaps an existing blocked window');
    }
    return prisma.doctorBlockedSlot.create({
      data: {
        doctorId,
        blockDate,
        startTime: input.startTime,
        endTime: input.endTime,
        reason: input.reason,
      },
    });
  },

  async deleteBlockedSlot(doctorId: string, id: string) {
    const row = await prisma.doctorBlockedSlot.findUnique({ where: { id } });
    if (!row || row.doctorId !== doctorId) throw Errors.notFound('Blocked slot');
    await prisma.doctorBlockedSlot.delete({ where: { id } });
  },
};
