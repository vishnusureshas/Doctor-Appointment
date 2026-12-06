import { Router } from 'express';
import { authController } from '../controllers/auth.controller';
import { validate } from '../middleware/validate';
import { authRateLimiter } from '../middleware/rateLimit';
import {
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from '../validators/auth.schema';

export const authRoutes = Router();

authRoutes.post('/register/patient', authRateLimiter, validate(registerSchema), authController.register('patient'));
authRoutes.post('/register/doctor', authRateLimiter, validate(registerSchema), authController.register('doctor'));
authRoutes.post('/login', authRateLimiter, validate(loginSchema), authController.login);
authRoutes.post('/logout', authController.logout);
authRoutes.post('/refresh', authController.refresh);
authRoutes.post('/verify-email', authRateLimiter, validate(verifyEmailSchema), authController.verifyEmail);
authRoutes.post('/forgot-password', authRateLimiter, validate(forgotPasswordSchema), authController.forgotPassword);
authRoutes.post('/reset-password', authRateLimiter, validate(resetPasswordSchema), authController.resetPassword);
