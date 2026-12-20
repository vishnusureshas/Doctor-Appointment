import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth';
import { requirePermission } from '../middleware/rbac';
import { validate } from '../middleware/validate';
import {
  paymentRateLimiter,
  paymentWebhookRateLimiter,
} from '../middleware/rateLimit';
import { paymentController } from '../controllers/payment.controller';
import { adminPaymentController, adminSchemas } from '../controllers/admin.controller';
import {
  createOrderSchema,
  verifyPaymentSchema,
} from '../validators/payment.schema';

export const paymentRoutes = Router();

// Public webhook — mounted with express.raw() in app.ts BEFORE the JSON
// parser so the HMAC signature covers the exact bytes (guide §21.2/§21.4).
paymentRoutes.post(
  '/webhook',
  paymentWebhookRateLimiter,
  paymentController.handleWebhook,
);

paymentRoutes.use(authenticate);
paymentRoutes.use(paymentRateLimiter);

paymentRoutes.post(
  '/create-order',
  requireRole('PATIENT'),
  validate(createOrderSchema),
  paymentController.createOrder,
);
paymentRoutes.post(
  '/verify',
  requireRole('PATIENT'),
  validate(verifyPaymentSchema),
  paymentController.verify,
);
paymentRoutes.get('/', requireRole('PATIENT', 'DOCTOR'), paymentController.listMine);
paymentRoutes.get(
  '/:id/receipt',
  requireRole('PATIENT', 'DOCTOR'),
  paymentController.receipt,
);
paymentRoutes.get('/:id', requireRole('PATIENT', 'DOCTOR'), paymentController.getOne);

// §49 convenience alias of POST /admin/payments/:id/refund — same handler,
// still gated by the payments.refund permission.
paymentRoutes.post(
  '/:id/refund',
  requirePermission('payments.refund'),
  validate(adminSchemas.refundPayment),
  adminPaymentController.refund,
);
