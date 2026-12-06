import { z } from 'zod';

const create = z
  .object({
    code: z.string().min(3).max(32).regex(/^[A-Za-z0-9_-]+$/),
    discountType: z.enum(['FLAT', 'PERCENT']),
    discountValue: z.coerce.number().int().min(1),
    minimumOrder: z.coerce.number().int().min(0).optional(),
    maximumDiscount: z.coerce.number().int().min(1).optional(),
    usageLimit: z.coerce.number().int().min(1).optional(),
    perUserLimit: z.coerce.number().int().min(1).max(100).optional(),
    startAt: z.string().min(4),
    expiresAt: z.string().min(4),
    specializationId: z.string().uuid().optional(),
    isActive: z.boolean().optional(),
  })
  .refine((v) => v.discountType !== 'PERCENT' || v.discountValue <= 100, {
    message: 'Percent discount cannot exceed 100',
    path: ['discountValue'],
  })
  .refine((v) => new Date(v.startAt) < new Date(v.expiresAt), {
    message: 'startAt must be before expiresAt',
    path: ['expiresAt'],
  });

// partial() must be applied to the plain object, not the refined schema.
const base = create.innerType().innerType();
const update = base.partial();

export const couponSchemas = { create, update };

export const validateCouponSchema = z.object({
  code: z.string().min(3).max(32),
  doctorId: z.string().uuid(),
  amount: z.coerce.number().int().min(0),
});
