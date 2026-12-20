import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import type { RequestHandler } from 'express';
import { RedisStore } from 'rate-limit-redis';
import { getRedis } from '../config/redis';
import { env } from '../config/env';

const isProduction = env.NODE_ENV === 'production';

// Global limits across API replicas need shared state. Tests and local dev
// without Redis use the in-memory store; production uses Redis. If Redis is
// unavailable, passOnStoreError lets requests through rather than failing them.
const useRedisStore =
  process.env.NODE_ENV !== 'test' &&
  process.env.RATE_LIMIT_STORE !== 'memory' &&
  Boolean(process.env.REDIS_URL);

const limitHandler: RequestHandler = (_req, res) => {
  res.status(429).json({
    success: false,
    message: 'Too many requests',
    code: 'RATE_LIMITED',
    errors: [],
  });
};

type RedisReply = boolean | number | string | Array<boolean | number | string>;

const buildStore = (prefix: string): RedisStore | undefined => {
  if (!useRedisStore) return undefined;
  return new RedisStore({
    prefix: `rl:${prefix}:`,
    sendCommand: (...args: string[]) =>
      getRedis().call(...(args as [string, ...string[]])) as Promise<RedisReply>,
  });
};

export const createRateLimiter = (
  windowMs: number,
  max: number,
  prefix = 'default',
): RequestHandler =>
  rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: limitHandler,
    // Client IP is resolved by the clientIp middleware (Netlify/Cloudflare
    // aware). ipKeyGenerator normalizes IPv6 so one host cannot rotate within
    // a /64 to bypass the limit.
    keyGenerator: (req) => ipKeyGenerator(req.clientIp ?? req.ip ?? ''),
    store: buildStore(prefix),
    passOnStoreError: true,
  });

// Keep strict production caps; development and test need higher ceilings for
// manual checks and the serial integration suite.
const ceiling = (productionMax: number, developmentMax: number) =>
  isProduction ? productionMax : developmentMax;

export const authRateLimiter = createRateLimiter(
  15 * 60 * 1000,
  ceiling(10, 100),
  'auth',
);

export const searchRateLimiter = createRateLimiter(
  60 * 1000,
  ceiling(120, 2000),
  'search',
);

const aiSearchMax = env.AI_SEARCH_RATE_LIMIT_PER_MINUTE;
export const aiSearchRateLimiter = createRateLimiter(
  60 * 1000,
  ceiling(aiSearchMax, Math.max(aiSearchMax * 10, 300)),
  'ai-search',
);

// Admin UIs fan out across several read endpoints (dashboard + each section),
// so a very low cap breaks normal navigation and live search. Production still
// keeps a firm per-IP ceiling (40 req/min); local development is effectively
// unlimited so manual QA and integration runs are not blocked.
export const adminRateLimiter = createRateLimiter(
  15 * 60 * 1000,
  ceiling(600, 10_000),
  'admin',
);

export const paymentRateLimiter = createRateLimiter(
  15 * 60 * 1000,
  ceiling(60, 600),
  'payment',
);

export const paymentWebhookRateLimiter = createRateLimiter(
  60 * 1000,
  ceiling(600, 6000),
  'webhook',
);

export const uploadRateLimiter = createRateLimiter(
  15 * 60 * 1000,
  ceiling(20, 200),
  'upload',
);
