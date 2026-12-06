import { app, markNotReady } from './app';
import { env } from './config/env';
import { logger } from './config/logger';
import { prisma } from './config/prisma';
import { closeRedis } from './config/redis';

// Start background workers in-process when a dedicated worker container is not
// used. Scaled deployments set ENABLE_JOBS=false here and run dist/worker.js.
let stopWorkerProcessors: (() => Promise<void>) | undefined;

if (env.ENABLE_JOBS) {
  void import('./jobs/processors')
    .then(({ startWorkers, stopWorkers }) => {
      stopWorkerProcessors = stopWorkers;
      return startWorkers();
    })
    .catch((e) => logger.error(`Failed to start workers: ${(e as Error).message}`));
}

if (env.NODE_ENV === 'production' && env.STORAGE_DRIVER === 'local') {
  logger.warn(
    'STORAGE_DRIVER=local uses instance-local disk: uploads are lost on restart and are not shared across replicas. Set STORAGE_DRIVER=s3 for production.',
  );
}

const server = app.listen(env.PORT, () => {
  logger.info(`Server listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
});

// Nginx/load-balancer keepalive is 60s; keep Node slightly above it so an idle
// socket is not closed by the upstream first.
server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;
server.requestTimeout = 30_000;

let shuttingDown = false;

async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  markNotReady();
  logger.info(`${signal} received, draining and shutting down gracefully...`);

  const forceExit = setTimeout(() => {
    logger.error(`Graceful shutdown timed out after ${env.SHUTDOWN_TIMEOUT_MS}ms`);
    process.exit(1);
  }, env.SHUTDOWN_TIMEOUT_MS);
  forceExit.unref();

  // Stop accepting new connections and let the load balancer see /health/ready
  // fail before the process disappears.
  await new Promise<void>((resolve) => {
    server.close(() => resolve());
    server.closeIdleConnections();
  });

  try {
    if (stopWorkerProcessors) await stopWorkerProcessors();
    await closeRedis();
    await prisma.$disconnect();
  } catch (e) {
    logger.error(`Error during shutdown: ${(e as Error).message}`);
  }

  clearTimeout(forceExit);
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

process.on('unhandledRejection', (reason) => {
  logger.error({ reason }, 'Unhandled promise rejection');
  process.exit(1);
});

process.on('uncaughtException', (err) => {
  logger.error({ err }, 'Uncaught exception');
  process.exit(1);
});
