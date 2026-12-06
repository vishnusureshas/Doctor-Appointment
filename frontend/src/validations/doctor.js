import { z } from 'zod';

const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

export const doctorProfileSchema = z.object({
  fullName: z.string().min(2, 'Full name is required').max(120),
  registrationNumber: z.string().max(60).optional(),
  qualification: z.string().max(255).optional(),
  experienceYears: z.coerce.number().int().min(0).max(80),
  consultationFee: z.coerce.number().int().min(0),
  currency: z.string().length(3, 'Use a 3-letter currency code'),
  bio: z.string().max(2000).optional(),
  languages: z.string().max(500).optional(),
  clinicName: z.string().max(150).optional(),
  clinicAddress: z.string().max(255).optional(),
  profilePhoto: z.union([z.literal(''), z.string().url('Enter a valid URL')]).optional(),
});

export const availabilitySchema = z
  .object({
    dayOfWeek: z.enum([
      'MONDAY',
      'TUESDAY',
      'WEDNESDAY',
      'THURSDAY',
      'FRIDAY',
      'SATURDAY',
      'SUNDAY',
    ]),
    startTime: z.string().regex(timeRegex, 'Use HH:mm'),
    endTime: z.string().regex(timeRegex, 'Use HH:mm'),
    breakStart: z.union([z.literal(''), z.string().regex(timeRegex, 'Use HH:mm')]).optional(),
    breakEnd: z.union([z.literal(''), z.string().regex(timeRegex, 'Use HH:mm')]).optional(),
    slotDuration: z.coerce.number().int().min(5).max(240),
    timezone: z.string().min(1).max(64),
    isActive: z.boolean().optional(),
  })
  .refine((value) => value.startTime < value.endTime, {
    path: ['endTime'],
    message: 'End time must be after start time',
  })
  .refine((value) => Boolean(value.breakStart) === Boolean(value.breakEnd), {
    path: ['breakStart'],
    message: 'Provide both break times or neither',
  })
  .refine(
    (value) =>
      !value.breakStart ||
      (value.breakStart >= value.startTime &&
        value.breakEnd <= value.endTime &&
        value.breakStart < value.breakEnd),
    { path: ['breakStart'], message: 'Break must sit inside the session window' },
  );

export const clinicScheduleSchema = z
  .object({
    clinicId: z.string().min(1, 'Choose a clinic'),
    dayOfWeek: z.enum([
      'MONDAY',
      'TUESDAY',
      'WEDNESDAY',
      'THURSDAY',
      'FRIDAY',
      'SATURDAY',
      'SUNDAY',
    ]),
    startTime: z.string().regex(timeRegex, 'Use HH:mm'),
    endTime: z.string().regex(timeRegex, 'Use HH:mm'),
    slotDuration: z.coerce.number().int().min(5).max(240),
  })
  .refine((value) => value.startTime < value.endTime, {
    path: ['endTime'],
    message: 'End time must be after start time',
  });

export const leaveSchema = z
  .object({
    leaveStart: z.string().min(1, 'Start is required'),
    leaveEnd: z.string().min(1, 'End is required'),
    reason: z.string().max(500).optional(),
  })
  .refine((value) => new Date(value.leaveStart) < new Date(value.leaveEnd), {
    path: ['leaveEnd'],
    message: 'End must be after start',
  });

export const blockedSlotSchema = z
  .object({
    blockDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a date'),
    startTime: z.string().regex(timeRegex, 'Use HH:mm'),
    endTime: z.string().regex(timeRegex, 'Use HH:mm'),
    reason: z.string().max(255).optional(),
  })
  .refine((value) => value.startTime < value.endTime, {
    path: ['endTime'],
    message: 'End time must be after start time',
  });

export const prescriptionItemSchema = z.object({
  medicineName: z.string().min(1, 'Medicine name is required').max(200),
  dosage: z.string().max(200).optional(),
  frequency: z.string().max(200).optional(),
  duration: z.string().max(200).optional(),
  route: z.string().max(100).optional(),
  instructions: z.string().max(500).optional(),
});

export const prescriptionSchema = z.object({
  appointmentId: z.string().min(1, 'Select an appointment'),
  diagnosis: z.string().max(1000).optional(),
  instructions: z.string().max(2000).optional(),
  followUpDate: z.string().optional(),
  items: z.array(prescriptionItemSchema).min(1, 'Add at least one medicine').max(50),
});
