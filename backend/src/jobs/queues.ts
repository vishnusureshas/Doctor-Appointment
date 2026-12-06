import { Queue } from 'bullmq';
import { getRedis } from '../config/redis';

// BullMQ queues (guide §31.3). Connections are lazy — created on first use.

const lazyQueue = (name: string) => {
  let queue: Queue | null = null;
  const get = () => {
    if (!queue) queue = new Queue(name, { connection: getRedis() });
    return queue;
  };
  return new Proxy({} as Queue, {
    get: (_t, prop: string) => {
      const q = get() as unknown as Record<string, unknown>;
      const value = q[prop];
      return typeof value === 'function' ? value.bind(q) : value;
    },
  });
};

export const notificationQueue = lazyQueue('notification');
export const reminderQueue = lazyQueue('appointment-reminder');
export const refundQueue = lazyQueue('refund');
export const holdCleanupQueue = lazyQueue('expired-hold-cleanup');
export const reportQueue = lazyQueue('report-generation');
