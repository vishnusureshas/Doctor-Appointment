import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { adminCouponController } from '../controllers/admin.controller';
import { validateCouponSchema } from '../validators/coupon.schema';

// Public coupon validation (§49). Admin CRUD lives under /admin/coupons.
export const couponRoutes = Router();

couponRoutes.post(
  '/validate',
  authenticate,
  requireRole('PATIENT'),
  validate(validateCouponSchema),
  adminCouponController.validate,
);
