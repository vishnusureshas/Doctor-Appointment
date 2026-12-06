import { z } from 'zod';

export const createSpecializationSchema = z.object({
  name: z.string().min(2).max(80),
  icon: z.string().max(255).optional(),
  sortOrder: z.coerce.number().int().min(0).optional(),
});

export const updateSpecializationSchema = z.object({
  name: z.string().min(2).max(80).optional(),
  icon: z.string().max(255).optional(),
  sortOrder: z.coerce.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
});
