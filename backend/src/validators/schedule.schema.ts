import { z } from 'zod';

const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

const availabilityBase = z.object({
  dayOfWeek: z.enum(['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY']),
  startTime: z.string().regex(timeRegex, 'Expected HH:mm'),
  endTime: z.string().regex(timeRegex, 'Expected HH:mm'),
  breakStart: z.string().regex(timeRegex, 'Expected HH:mm').optional(),
  breakEnd: z.string().regex(timeRegex, 'Expected HH:mm').optional(),
  slotDuration: z.coerce.number().int().min(5).max(240).optional(),
  timezone: z.string().max(64).optional(),
  isActive: z.boolean().optional(),
});

export const createAvailabilitySchema = availabilityBase
  .refine((v) => v.startTime < v.endTime, {
    message: 'startTime must be before endTime',
    path: ['endTime'],
  })
  .refine((v) => Boolean(v.breakStart) === Boolean(v.breakEnd), {
    message: 'breakStart and breakEnd must be provided together',
    path: ['breakStart'],
  })
  .refine(
    (v) =>
      !v.breakStart ||
      (v.breakStart >= v.startTime && v.breakEnd! <= v.endTime && v.breakStart < v.breakEnd!),
    { message: 'Break must be inside the session window', path: ['breakStart'] },
  );

// PATCH may explicitly clear a break window by sending null for both fields.
export const updateAvailabilitySchema = availabilityBase.partial().extend({
  breakStart: z.string().regex(timeRegex, 'Expected HH:mm').nullable().optional(),
  breakEnd: z.string().regex(timeRegex, 'Expected HH:mm').nullable().optional(),
});

export const createLeaveSchema = z
  .object({
    leaveStart: z.string().min(4),
    leaveEnd: z.string().min(4),
    reason: z.string().max(500).optional(),
  })
  .refine((v) => new Date(v.leaveStart) < new Date(v.leaveEnd), {
    message: 'leaveStart must be before leaveEnd',
    path: ['leaveEnd'],
  });

export const createBlockedSlotSchema = z
  .object({
    blockDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    startTime: z.string().regex(timeRegex, 'Expected HH:mm'),
    endTime: z.string().regex(timeRegex, 'Expected HH:mm'),
    reason: z.string().max(255).optional(),
  })
  .refine((v) => v.startTime < v.endTime, {
    message: 'startTime must be before endTime',
    path: ['endTime'],
  });
