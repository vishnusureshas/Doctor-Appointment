import { z } from 'zod';
import { DATE_ONLY_PATTERN, isValidDateOnly } from '../utils/date';

export const updatePatientSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  dateOfBirth: z
    .string()
    .regex(DATE_ONLY_PATTERN, 'Expected YYYY-MM-DD')
    .refine(isValidDateOnly, 'Expected a valid YYYY-MM-DD date')
    .optional(),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER', 'UNDISCLOSED']).optional(),
  profilePhoto: z.string().url().max(2048).optional(),
  address: z.string().max(255).optional(),
  city: z.string().max(120).optional(),
  state: z.string().max(120).optional(),
  country: z.string().max(120).optional(),
  emergencyContact: z.string().max(20).optional(),
  preferredLanguage: z.string().max(50).optional(),
});
