import { z } from 'zod';

const GENDERS = ['MALE', 'FEMALE', 'OTHER', 'UNDISCLOSED'];

const optionalText = (max, message) =>
  z
    .string()
    .trim()
    .max(max, message)
    .optional()
    .or(z.literal(''));

export const patientProfileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters')
    .max(120, 'Full name must be at most 120 characters'),
  phone: z
    .string()
    .trim()
    .refine((value) => value === '' || (value.length >= 6 && value.length <= 20), {
      message: 'Phone must be 6-20 characters',
    })
    .optional(),
  dateOfBirth: z
    .string()
    .trim()
    .refine((value) => value === '' || /^\d{4}-\d{2}-\d{2}$/.test(value), {
      message: 'Use the YYYY-MM-DD format',
    })
    .optional(),
  gender: z
    .string()
    .trim()
    .refine((value) => value === '' || GENDERS.includes(value), { message: 'Select a gender' })
    .optional(),
  address: optionalText(255, 'Address must be at most 255 characters'),
  city: optionalText(120, 'City must be at most 120 characters'),
  state: optionalText(120, 'State must be at most 120 characters'),
  country: optionalText(120, 'Country must be at most 120 characters'),
  emergencyContact: optionalText(20, 'Emergency contact must be at most 20 characters'),
  preferredLanguage: optionalText(50, 'Preferred language must be at most 50 characters'),
});

export const GENDER_OPTIONS = [
  { value: '', label: 'Not specified' },
  { value: 'MALE', label: 'Male' },
  { value: 'FEMALE', label: 'Female' },
  { value: 'OTHER', label: 'Other' },
  { value: 'UNDISCLOSED', label: 'Prefer not to say' },
];
