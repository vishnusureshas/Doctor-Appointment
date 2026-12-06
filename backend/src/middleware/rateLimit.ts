import rateLimit from 'express-rate-limit';
import type { RequestHandler } from 'express';

const isProduction = process.env.NODE_ENV === 'production';

const limitHandler: RequestHandler = (_req, res) => {
  res.status(429).json({
    success: false,
    message: 'Too many requests',
    code: 'RATE_LIMITED',
    errors: [],
  });
};

export const createRateLimiter = (windowMs: number, max: number): RequestHandler =>
  rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: limitHandler,
  });

// Keep strict production caps; development and test need higher ceilings for
// manual checks and the serial integration suite.
const ceiling = (productionMax: number, developmentMax: number) =>
  isProduction ? productionMax : developmentMax;

export const authRateLimiter = createRateLimiter(
  15 * 60 * 1000,
  ceiling(10, 100),
);

export const searchRateLimiter = createRateLimiter(60 * 1000, 120);

// Admin UIs fan out across several read endpoints (dashboard + each section),
// so a very low cap breaks normal navigation and live search. Production still
// keeps a firm per-IP ceiling (40 req/min); local development is effectively
// unlimited so manual QA and integration runs are not blocked.
export const adminRateLimiter = createRateLimiter(
  15 * 60 * 1000,
  ceiling(600, 10_000),
);

export const paymentRateLimiter = createRateLimiter(
  15 * 60 * 1000,
  ceiling(60, 600),
);

export const paymentWebhookRateLimiter = createRateLimiter(
  60 * 1000,
  ceiling(600, 6000),
);

export const uploadRateLimiter = createRateLimiter(
  15 * 60 * 1000,
  ceiling(20, 200),
);
