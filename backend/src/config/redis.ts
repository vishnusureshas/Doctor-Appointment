import { Redis } from 'ioredis';
import { env } from './env';

// Shared Redis connection (queues + cache, guide §31/§42).
// Lazy singleton so modules can import it without connecting at boot.
let client: Redis | null = null;

export function getRedis(): Redis {
  if (!client) {
    client = new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: null, // required by BullMQ
      enableReadyCheck: true,
    });
    client.on('error', (err) => {
      // Never crash the API on transient Redis failures; cache fails soft
      // and queue producers surface their own errors.
      // eslint-disable-next-line no-console
      console.error(`[redis] ${err.message}`);
    });
  }
  return client;
}

export async function closeRedis(): Promise<void> {
  if (!client) return;
  const instance = client;
  client = null;
  try {
    await instance.quit();
  } catch {
    instance.disconnect();
  }
}
