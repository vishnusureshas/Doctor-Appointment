import { prisma } from '../config/prisma';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { Errors } from '../utils/errors';

// Notification service (guide §31.2): in-app record + per-channel delivery rows.
// External channels are dispatched through BullMQ by the jobs module.

export const NOTIFICATION_EVENTS = [
  'ACCOUNT_CREATED',
  'EMAIL_VERIFICATION',
  'PASSWORD_RESET',
  'DOCTOR_REGISTERED',
  'DOCTOR_VERIFIED',
  'DOCTOR_REJECTED',
  'DOCTOR_SUSPENDED',
  'APPOINTMENT_CREATED',
  'APPOINTMENT_CONFIRMED',
  'APPOINTMENT_RESCHEDULED',
  'APPOINTMENT_CANCELLED',
  'PAYMENT_SUCCESS',
  'PAYMENT_FAILED',
  'REFUND_SUCCESS',
  'APPOINTMENT_REMINDER',
  'PRESCRIPTION_CREATED',
  'COMPLAINT_UPDATED',
] as const;

type Channel = 'IN_APP' | 'EMAIL' | 'PUSH' | 'SMS';

export interface NotifyOptions {
  // Delivered only to the external EMAIL job payload. Secrets such as raw
  // verification/reset tokens must never be persisted in notification.data.
  emailData?: Record<string, unknown>;
}

export async function notify(
  userId: string,
  type: string,
  title: string,
  message: string,
  data?: object,
  channels: Channel[] = ['IN_APP'],
  options: NotifyOptions = {},
) {
  const notification = await prisma.notification.create({
    data: { userId, type, title, message, data: data as never },
  });
  await prisma.notificationDelivery.createMany({
    data: channels.map((channel) => ({ notificationId: notification.id, channel })),
  });

  // Enqueue external channel deliveries lazily so the API works even when
  // jobs are disabled (dev) — the queue add is fire-and-forget.
  if (env.NODE_ENV !== 'test' && channels.some((c) => c !== 'IN_APP')) {
    void import('../jobs/queues')
      .then(({ notificationQueue }) =>
        Promise.all(
          channels
            .filter((c) => c !== 'IN_APP')
            .map((channel) =>
              notificationQueue.add(
                'deliver',
                {
                  notificationId: notification.id,
                  channel,
                  ...(channel === 'EMAIL' && options.emailData
                    ? { deliveryData: options.emailData }
                    : {}),
                },
                { attempts: 3, backoff: { type: 'exponential', delay: 5000 } },
              ),
            ),
        ),
      )
      .catch((e) => logger.warn(`notification enqueue failed: ${(e as Error).message}`));
  }
  return notification;
}

// Resolve a patient profile id to its owning user id (for notification routing).
export async function patientUserId(patientId: string): Promise<string | null> {
  const p = await prisma.patient.findUnique({ where: { id: patientId }, select: { userId: true } });
  return p?.userId ?? null;
}

export async function doctorUserId(doctorId: string): Promise<string | null> {
  const d = await prisma.doctor.findUnique({ where: { id: doctorId }, select: { userId: true } });
  return d?.userId ?? null;
}

export const notificationService = {
  async list(userId: string, page: number, limit: number, unreadOnly: boolean) {
    const where = { userId, ...(unreadOnly ? { readAt: null } : {}) };
    const [data, total] = await Promise.all([
      prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.notification.count({ where }),
    ]);
    return { data, total };
  },

  async markRead(userId: string, id: string) {
    const row = await prisma.notification.findUnique({ where: { id } });
    if (!row || row.userId !== userId) return null;
    return prisma.notification.update({
      where: { id },
      data: { readAt: row.readAt ?? new Date() },
    });
  },

  async markAllRead(userId: string) {
    const result = await prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
    return result.count;
  },

  async registerDeviceToken(input: {
    userId: string;
    token: string;
    platform?: string;
    userAgent?: string;
  }) {
    const existing = await prisma.deviceToken.findUnique({ where: { token: input.token } });
    if (existing && existing.userId !== input.userId) throw Errors.forbidden();

    return prisma.deviceToken.upsert({
      where: { token: input.token },
      update: {
        platform: input.platform ?? existing?.platform ?? 'ANDROID',
        userAgent: input.userAgent,
        lastSeenAt: new Date(),
      },
      create: {
        userId: input.userId,
        token: input.token,
        platform: input.platform ?? 'ANDROID',
        userAgent: input.userAgent,
      },
    });
  },

  async unregisterDeviceToken(userId: string, token: string) {
    const result = await prisma.deviceToken.deleteMany({ where: { userId, token } });
    return result.count;
  },
};

export const defaultChannels = (): Channel[] => {
  // External channels only when configured (guide §31 — never leak medical
  // details through push/SMS; payload text is generic).
  const channels: Channel[] = ['IN_APP'];
  if (env.SMTP_URL) channels.push('EMAIL');
  return channels;
};

export const reminderChannels = (): Channel[] => {
  const channels = defaultChannels();
  if (env.SMS_PROVIDER !== 'none') channels.push('SMS');
  if (env.FCM_SERVER_KEY) channels.push('PUSH');
  return channels;
};
