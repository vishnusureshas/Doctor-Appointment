import { z } from 'zod';

export const createOrderSchema = z.object({
  paymentId: z.string().uuid(),
});

export const verifyPaymentSchema = z.object({
  paymentId: z.string().uuid(),
  txnId: z.string().min(1).max(128),
  signature: z.string().min(1).max(512),
});
