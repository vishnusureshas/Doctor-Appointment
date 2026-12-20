import { z } from 'zod';
import { DATE_ONLY_PATTERN, isValidDateOnly } from '../utils/date';

const dateOnlySchema = z
  .string()
  .regex(DATE_ONLY_PATTERN)
  .refine(isValidDateOnly, 'Expected a valid YYYY-MM-DD date');

export const createAppointmentSchema = z.object({
  doctorId: z.string().uuid(),
  clinicId: z.string().uuid().optional(),
  appointmentDate: dateOnlySchema,
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  consultationType: z.enum(['IN_PERSON', 'VIDEO', 'PHONE']),
  reason: z.string().max(500).optional(),
  couponCode: z.string().max(32).optional(),
});

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const rescheduleAppointmentSchema = z.object({
  appointmentDate: dateOnlySchema,
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
});

export const cancelAppointmentSchema = z.object({
  reason: z.string().max(500).optional(),
});

export const completeAppointmentSchema = z.object({
  notes: z.string().max(2000).optional(),
  diagnosis: z.string().max(500).optional(),
});
