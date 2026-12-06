import { createServer } from 'http';
import { env } from './config/env';
import { logger } from './config/logger';
import { prisma } from './config/prisma';
import { closeRedis, getRedis } from './config/redis';
import { startWorkers, stopWorkers } from './jobs/processors';

let shuttingDown = false;

const server = createServer(async (req, res) => {
  if (req.url === '/health/live') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ status: 'alive' }));
    return;
  }

  if (req.url === '/health/ready') {
    if (shuttingDown) {
      res.writeHead(503, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ status: 'draining', redis: true }));
      return;
    }
    try {
      await Promise.race([
        getRedis().ping(),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('redis ping timeout')), 2_000),
        ),
      ]);
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ status: 'ready', redis: true }));
    } catch {
      res.writeHead(503, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ status: 'not-ready', redis: false }));
    }
    return;
  }

  res.writeHead(404, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ status: 'not-found' }));
});

server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;

server.listen(env.WORKER_HEALTH_PORT, () => {
  logger.info(`Worker health server listening on http://localhost:${env.WORKER_HEALTH_PORT}`);
});

startWorkers().catch((e) => {
  logger.error(`Failed to start worker processors: ${(e as Error).message}`);
  process.exit(1);
});

async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info(`${signal} received, stopping workers gracefully...`);

  const forceExit = setTimeout(() => {
    logger.error(`Graceful shutdown timed out after ${env.SHUTDOWN_TIMEOUT_MS}ms`);
    process.exit(1);
  }, env.SHUTDOWN_TIMEOUT_MS);
  forceExit.unref();

  await new Promise<void>((resolve) => {
    server.close(() => resolve());
    server.closeIdleConnections();
  });

  try {
    await stopWorkers();
    await closeRedis();
    await prisma.$disconnect();
  } catch (e) {
    logger.error(`Error during worker shutdown: ${(e as Error).message}`);
  }

  clearTimeout(forceExit);
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

process.on('unhandledRejection', (reason) => {
  logger.error({ reason }, 'Unhandled promise rejection in worker');
  process.exit(1);
});

process.on('uncaughtException', (err) => {
  logger.error({ err }, 'Uncaught exception in worker');
  process.exit(1);
});
