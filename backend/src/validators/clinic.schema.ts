import { z } from 'zod';

const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

export const createClinicSchema = z.object({
  name: z.string().min(1).max(150),
  address: z.string().max(255).optional(),
  city: z.string().max(100).optional(),
  timezone: z.string().max(64).optional(),
  isActive: z.boolean().optional(),
});

export const updateClinicSchema = createClinicSchema.partial();

export const assignClinicDoctorSchema = z.object({
  doctorId: z.string().uuid(),
});

// Doctor self-service: attach/detach their own profile to a clinic.
export const addDoctorClinicSchema = z.object({
  clinicId: z.string().uuid(),
});

export const createClinicScheduleSchema = z
  .object({
    clinicId: z.string().uuid(),
    dayOfWeek: z.enum([
      'MONDAY',
      'TUESDAY',
      'WEDNESDAY',
      'THURSDAY',
      'FRIDAY',
      'SATURDAY',
      'SUNDAY',
    ]),
    startTime: z.string().regex(timeRegex, 'Expected HH:mm'),
    endTime: z.string().regex(timeRegex, 'Expected HH:mm'),
    slotDuration: z.coerce.number().int().min(5).max(240).optional(),
  })
  .refine((v) => v.startTime < v.endTime, {
    message: 'startTime must be before endTime',
    path: ['endTime'],
  });

export const updateClinicScheduleSchema = z.object({
  dayOfWeek: z
    .enum(['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'])
    .optional(),
  startTime: z.string().regex(timeRegex, 'Expected HH:mm').optional(),
  endTime: z.string().regex(timeRegex, 'Expected HH:mm').optional(),
  slotDuration: z.coerce.number().int().min(5).max(240).optional(),
});

export type CreateClinicInput = z.infer<typeof createClinicSchema>;
export type UpdateClinicInput = z.infer<typeof updateClinicSchema>;
export type CreateClinicScheduleInput = z.infer<typeof createClinicScheduleSchema>;
export type UpdateClinicScheduleInput = z.infer<typeof updateClinicScheduleSchema>;
