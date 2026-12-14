import { z } from 'zod';

export const requestRefundSchema = z.object({
  appointmentId: z.string().uuid(),
  reason: z.string().max(500).optional(),
});
