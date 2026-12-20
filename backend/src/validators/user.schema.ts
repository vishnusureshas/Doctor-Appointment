import { z } from 'zod';

export const updateUserSchema = z.object({
  phone: z
    .string()
    .trim()
    .min(6)
    .max(20)
    .regex(/^[+0-9()\-\s]+$/, 'Invalid phone number')
    .optional(),
});
