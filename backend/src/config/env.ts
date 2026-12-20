import 'dotenv/config';
import { z } from 'zod';

const isProd = process.env.NODE_ENV === 'production';

const DEV_FILE_SIGNING_SECRET = 'dev_file_signing_secret_change_me';
const DEV_PAYMENT_WEBHOOK_SECRET = 'dev_webhook_secret_change_me';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000),
  // Dedicated health endpoint for the background-worker container.
  WORKER_HEALTH_PORT: z.coerce.number().int().positive().default(4001),
  CORS_ORIGINS: z.string().default('http://localhost:5173,http://localhost:3000'),
  // Number of reverse-proxy hops in front of Express (Nginx/load balancer).
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),

  DATABASE_URL: z.string(),

  // Redis (guide §3) — required, used for queues/cache.
  REDIS_URL: z.string().default('redis://localhost:6379'),

  // JWT — production MUST provide strong secrets (guide §3.2 / §36).
  // Development falls back to well-known dev values so local boot keeps working.
  JWT_ACCESS_SECRET: isProd
    ? z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 chars in production')
    : z.string().min(16).default('dev_access_secret_change_me'),
  JWT_REFRESH_SECRET: isProd
    ? z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 chars in production')
    : z.string().min(16).default('dev_refresh_secret_change_me'),
  JWT_ACCESS_TTL: z.string().regex(/^\d+(ms|s|m|h|d)$/, 'Invalid duration format').default('15m'),
  JWT_REFRESH_TTL: z.string().regex(/^\d+(ms|s|m|h|d)$/, 'Invalid duration format').default('30d'),

  // Separate secret for short-lived private-file URLs. Never reuse a JWT key.
  FILE_SIGNING_SECRET: isProd
    ? z.string().min(32, 'FILE_SIGNING_SECRET must be at least 32 chars in production')
    : z.string().min(16).default(DEV_FILE_SIGNING_SECRET),

  DEFAULT_TIMEZONE: z.string().default('Asia/Kolkata'),
  DEFAULT_CURRENCY: z.string().default('INR'),
  DEFAULT_SLOT_DURATION: z.coerce.number().default(20),

  // Payments (guide §21) — gateway-agnostic HMAC verification.
  PAYMENT_GATEWAY: z.string().default('razorpay'),
  // The frontend branches on this server setting (never on VITE_* env).
  // Development uses the sandbox panel; production requires a live gateway.
  PAYMENT_MODE: z.enum(['test_sandbox', 'live']).default(isProd ? 'live' : 'test_sandbox'),
  PAYMENT_KEY_ID: z.string().default(''),
  PAYMENT_KEY_SECRET: z.string().default(''),
  PAYMENT_WEBHOOK_SECRET: z.string().default(DEV_PAYMENT_WEBHOOK_SECRET),
  RAZORPAY_API_BASE: z.string().url().default('https://api.razorpay.com/v1'),

  // Doctor payouts (guide §30). Manual mode settles the admin action locally;
  // RazorpayX requires the payout account + each doctor's fund account id.
  PAYOUT_PROVIDER: z.enum(['manual', 'razorpayx']).default('manual'),
  PAYOUT_KEY_ID: z.string().default(''),
  PAYOUT_KEY_SECRET: z.string().default(''),
  PAYOUT_ACCOUNT_NUMBER: z.string().default(''),
  PAYOUT_API_BASE: z.string().url().default('https://api.razorpay.com/v1'),
  PAYOUT_MODE: z.enum(['IMPS', 'NEFT', 'UPI']).default('IMPS'),

  // Video consultations (guide §24). Jitsi works without credentials; set the
  // JWT app id/secret to require signed rooms on a private deployment.
  VIDEO_PROVIDER: z.enum(['jitsi', 'generic', 'none']).default('jitsi'),
  VIDEO_BASE_URL: z.string().url().default('https://meet.jit.si'),
  VIDEO_ROOM_PREFIX: z.string().default('doctor-appt'),
  VIDEO_JWT_APP_ID: z.string().default(''),
  VIDEO_JWT_SECRET: z.string().default(''),
  VIDEO_JWT_SUBDOMAIN: z.string().default('meet.jit.si'),
  VIDEO_MEETING_TTL_MINUTES: z.coerce.number().int().positive().default(120),

  // Private file storage (guide §35). Local disk is the development default;
  // set STORAGE_DRIVER=s3 for S3-compatible object storage.
  STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
  UPLOAD_DIR: z.string().default('uploads'),
  S3_BUCKET: z.string().default(''),
  S3_REGION: z.string().default(''),
  S3_ACCESS_KEY: z.string().default(''),
  S3_SECRET_KEY: z.string().default(''),
  S3_ENDPOINT: z.string().url().or(z.literal('')).default(''),
  S3_FORCE_PATH_STYLE: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  S3_SERVER_SIDE_ENCRYPTION: z
    .enum(['AES256', 'aws:kms', 'none'])
    .default('AES256'),
  S3_KMS_KEY_ID: z.string().default(''),
  S3_SIGNED_URL_TTL_SECONDS: z.coerce.number().int().positive().default(300),

  // Notifications (guide §31): external channels activate only when the
  // provider is configured; otherwise deliveries fail visibly, never silently.
  SMTP_URL: z.string().default(''),
  SMTP_FROM: z.string().default('no-reply@doctor-appointment.local'),
  SMS_PROVIDER: z.enum(['none', 'twilio']).default('none'),
  TWILIO_ACCOUNT_SID: z.string().default(''),
  TWILIO_AUTH_TOKEN: z.string().default(''),
  TWILIO_FROM: z.string().default(''),
  // Push uses the legacy FCM server key; device tokens are registered by the
  // authenticated client and stored in device_tokens.
  FCM_SERVER_KEY: z.string().default(''),
  // Public app origin used in verification / password-reset email links.
  APP_URL: z.string().default('http://localhost:5173'),

  // Background workers (BullMQ) run in-process by default; set false for
  // scaled deployments with a dedicated worker container (guide §37).
  ENABLE_JOBS: z
    .string()
    .optional()
    .transform((v) => v !== 'false'),
  SHUTDOWN_TIMEOUT_MS: z.coerce.number().int().positive().default(15_000),

  // Semantic doctor search. Disabled by default; the keyword search keeps
  // working when the provider is unavailable or over quota.
  AI_ENABLED: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  AI_PROVIDER: z.enum(['none', 'gemini']).default('none'),
  GEMINI_API_KEY: z.string().default(''),
  AI_EMBEDDING_MODEL: z.string().default('gemini-embedding-001'),
  AI_EMBEDDING_DIMENSIONS: z.coerce.number().int().positive().default(768),
  AI_TIMEOUT_MS: z.coerce.number().int().positive().default(15_000),
  AI_MAX_QUERY_CHARS: z.coerce.number().int().min(3).max(2_000).default(200),
  AI_QUERY_CACHE_TTL_SECONDS: z.coerce.number().int().positive().default(3_600),
  AI_DAILY_EMBEDDING_LIMIT: z.coerce.number().int().positive().default(900),
  AI_SEARCH_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(30),
  AI_INDEX_CACHE_TTL_SECONDS: z.coerce.number().int().positive().default(600),

  LOG_LEVEL: z.string().default('info'),
}).superRefine((data, ctx) => {
  if (data.NODE_ENV !== 'production') return;

  const origins = data.CORS_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  const hasInvalidOrigin = origins.some((origin) => {
    if (!/^https:\/\//i.test(origin)) return true;
    try {
      const parsed = new URL(origin);
      return (
        parsed.origin !== origin ||
        parsed.hostname === 'localhost' ||
        parsed.hostname === '127.0.0.1'
      );
    } catch {
      return true;
    }
  });

  if (!origins.length || hasInvalidOrigin) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['CORS_ORIGINS'],
      message: 'Production CORS_ORIGINS must contain only HTTPS app origins (no localhost)',
    });
  }

  if (!data.APP_URL.startsWith('https://')) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['APP_URL'],
      message: 'Production APP_URL must use HTTPS',
    });
  }

  if (data.PAYMENT_WEBHOOK_SECRET === DEV_PAYMENT_WEBHOOK_SECRET) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['PAYMENT_WEBHOOK_SECRET'],
      message: 'Production PAYMENT_WEBHOOK_SECRET must not be the development default',
    });
  }

  if (data.FILE_SIGNING_SECRET === DEV_FILE_SIGNING_SECRET) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['FILE_SIGNING_SECRET'],
      message: 'Production FILE_SIGNING_SECRET must not be the development default',
    });
  }

  if (data.PAYMENT_MODE !== 'live') {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['PAYMENT_MODE'],
      message: 'Production requires PAYMENT_MODE=live (test_sandbox is not allowed)',
    });
  }

  if (data.PAYMENT_MODE === 'live' && (!data.PAYMENT_KEY_ID || !data.PAYMENT_KEY_SECRET)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['PAYMENT_KEY_ID'],
      message: 'Live payments require PAYMENT_KEY_ID and PAYMENT_KEY_SECRET',
    });
  }

  if (data.JWT_ACCESS_SECRET === data.JWT_REFRESH_SECRET) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['JWT_REFRESH_SECRET'],
      message: 'JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be different',
    });
  }

  if (data.FILE_SIGNING_SECRET === data.JWT_ACCESS_SECRET) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['FILE_SIGNING_SECRET'],
      message: 'FILE_SIGNING_SECRET must be different from JWT_ACCESS_SECRET',
    });
  }

  if (data.STORAGE_DRIVER === 's3') {
    if (!data.S3_BUCKET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['S3_BUCKET'],
        message: 'S3 storage requires S3_BUCKET',
      });
    }
    if (!data.S3_REGION) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['S3_REGION'],
        message: 'S3 storage requires S3_REGION (use "auto" for Cloudflare R2)',
      });
    }
    // Either provide a key pair or leave both empty to use the AWS default
    // credential chain (instance/container role, environment, shared config).
    if (Boolean(data.S3_ACCESS_KEY) !== Boolean(data.S3_SECRET_KEY)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['S3_ACCESS_KEY'],
        message: 'Set both S3_ACCESS_KEY and S3_SECRET_KEY, or leave both empty for the default credential chain',
      });
    }
    if (data.S3_SERVER_SIDE_ENCRYPTION === 'aws:kms' && !data.S3_KMS_KEY_ID) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['S3_KMS_KEY_ID'],
        message: 'aws:kms encryption requires S3_KMS_KEY_ID',
      });
    }
  }
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:');
  console.error(parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
