import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';

import { env } from './config/env';
import { prisma } from './config/prisma';
import { requestId } from './middleware/requestId';
import { requestLogger } from './middleware/requestLogger';
import { clientIp } from './middleware/clientIp';
import { recordRequest, recordDuration, metricsText } from './metrics';
import { maintenanceGuard } from './middleware/maintenance';
import { errorHandler } from './middleware/errorHandler';
import { apiRouter } from './routes';

export const app = express();

let shuttingDown = false;

// Called on SIGTERM so the load balancer stops routing to this instance before
// the process drains and exits.
export function markNotReady() {
  shuttingDown = true;
}

if (env.TRUST_PROXY_HOPS > 0) {
  app.set('trust proxy', env.TRUST_PROXY_HOPS);
}

app.use(helmet());
app.use(
  cors({
    origin: env.CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean),
    credentials: true,
  }),
);
app.use(compression());

// Payment webhook needs the exact raw bytes for HMAC verification (§21.2/§21.4):
// mount express.raw() BEFORE the JSON parser so the body is never re-serialized.
app.use(
  '/api/v1/payments/webhook',
  express.raw({ type: '*/*', limit: '1mb' }),
);

app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use(clientIp);
app.use(requestId);
app.use(requestLogger);

// Request metrics for /metrics (§51.3) — recorded on response finish.
app.use((req, res, next) => {
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    recordRequest(req.method, res.statusCode);
    recordDuration(Number(process.hrtime.bigint() - start) / 1e9);
  });
  next();
});

app.use(maintenanceGuard);

// Prometheus scrape endpoint (§51.3) — put behind network restriction in
// production (same class of endpoint as /health).
app.get('/metrics', (_req, res) => {
  res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
  res.send(metricsText());
});

app.get('/health', (_req, res) => res.json({ status: 'ok' }));
app.get('/health/live', (_req, res) => res.json({ status: 'alive' }));
app.get('/health/ready', async (_req, res) => {
  if (shuttingDown) {
    return res.status(503).json({ status: 'draining', db: true });
  }
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ready', db: true });
  } catch {
    res.status(503).json({ status: 'not-ready', db: false });
  }
});

app.use('/api/v1', apiRouter);

app.use((_req, res) => {
  res.status(404).json({ success: false, message: 'Route not found', code: 'NOT_FOUND', errors: [] });
});

app.use(errorHandler);
