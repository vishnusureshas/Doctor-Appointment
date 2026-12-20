import type { RequestHandler } from 'express';
import { getSetting } from '../services/settings.service';
import { AppError } from '../utils/errors';

// Maintenance mode (guide §45): non-GET writes are blocked while enabled;
// admin routes, existing sessions' GETs, and health checks remain up.

export const maintenanceGuard: RequestHandler = async (req, _res, next) => {
  try {
    const on = await getSetting<boolean>('maintenance_mode', false);
    if (!on) return next();

    // Admin operations stay accessible, and payment webhooks must keep flowing
    // so already-captured payments are never left unconfirmed during maintenance.
    if (
      req.path.startsWith('/api/v1/admin') ||
      req.path.startsWith('/admin') ||
      req.path.startsWith('/health') ||
      req.path.startsWith('/api/v1/health') ||
      req.path.startsWith('/api/v1/payments/webhook')
    ) {
      return next();
    }
    if (req.method !== 'GET') {
      throw new AppError(
        503,
        'MAINTENANCE_MODE',
        'Platform is under maintenance. Please try again later.',
      );
    }
    next();
  } catch (e) {
    next(e);
  }
};
