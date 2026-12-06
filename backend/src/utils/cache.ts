// Redis cache helpers (guide §42). Fail-soft: if Redis is down, requests
// still work — we just skip the cache. Never cache private medical data.
//
// Every Redis call is raced against a short timeout: ioredis queues commands
// offline while reconnecting (and `maxRetriesPerRequest: null`, required by
// BullMQ, means they never reject), so without this guard a Redis outage
// would hang the request instead of failing soft.
import { getRedis } from '../config/redis';
import { logger } from '../config/logger';

const REDIS_OP_TIMEOUT_MS = 1000;

function bounded<T>(op: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`redis operation timed out after ${REDIS_OP_TIMEOUT_MS}ms`)),
      REDIS_OP_TIMEOUT_MS,
    );
    timer.unref?.();
    op.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  try {
    const raw = await bounded(getRedis().get(key));
    return raw ? (JSON.parse(raw) as T) : null;
  } catch (e) {
    logger.warn(`cacheGet failed for ${key}: ${(e as Error).message}`);
    return null;
  }
}

export async function cacheSet(key: string, value: unknown, ttlSeconds = 300) {
  try {
    await bounded(getRedis().set(key, JSON.stringify(value), 'EX', ttlSeconds));
  } catch (e) {
    logger.warn(`cacheSet failed for ${key}: ${(e as Error).message}`);
  }
}

export async function cacheDel(...keys: string[]) {
  if (!keys.length) return;
  try {
    await bounded(getRedis().del(...keys));
  } catch (e) {
    logger.warn(`cacheDel failed: ${(e as Error).message}`);
  }
}