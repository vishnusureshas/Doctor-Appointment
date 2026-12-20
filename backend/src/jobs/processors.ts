import { Worker, Queue, type JobsOptions } from 'bullmq';
import nodemailer from 'nodemailer';
import { getRedis } from '../config/redis';
import { prisma } from '../config/prisma';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { notify, reminderChannels } from '../services/notification.service';
import { refundService } from '../services/refund.service';
import { reportService } from '../services/report.service';
import { refundViaGateway } from '../utils/gateway';
import { sendPush } from '../utils/push';
import { sendSms } from '../utils/sms';
import { createPrivateFileUrl, savePrivateFile } from '../utils/storage';
import { cleanExpiredHolds, purgeExpired } from './holdCleanup.job';

// BullMQ processors + in-process worker bootstrap (guide §31).
// Started from server.ts when ENABLE_JOBS != false (§37 worker container
// can run the same startWorkers with the API disabled).

const DAY_MS = 24 * 60 * 60 * 1000;

// Reminder processor (guide §31.4) — re-validates; idempotent per offset.
export async function processReminder(job: { data: { appointmentId: string; userId: string; offset: number } }) {
  const appt = await prisma.appointment.findUnique({ where: { id: job.data.appointmentId } });
  if (!appt) return; // already deleted
  if (appt.status !== 'CONFIRMED') return; // cancelled/rescheduled

  const type = `APPOINTMENT_REMINDER:${job.data.offset}`;
  const already = await prisma.notification.findFirst({
    where: {
      userId: job.data.userId,
      type,
      data: { path: ['appointmentId'], equals: appt.id },
    },
  });
  if (already) return; // idempotent

  await notify(
    job.data.userId,
    type,
    'Appointment reminder',
    'You have an upcoming appointment',
    { appointmentId: appt.id },
    reminderChannels(),
  );
}

// Email body builder (§31): the raw token travels in the link, the message
// text itself is generic and never contains medical detail.
function renderEmail(
  notification: { type: string; message: string },
  deliveryData?: Record<string, unknown>,
): string {
  let text = notification.message;
  const token = typeof deliveryData?.token === 'string' ? deliveryData.token : undefined;
  if (token && notification.type === 'EMAIL_VERIFICATION') {
    text += `\n\nVerify your account: ${env.APP_URL}/verify-email?token=${token}`;
  } else if (token && notification.type === 'PASSWORD_RESET') {
    text +=
      `\n\nReset your password: ${env.APP_URL}/reset-password?token=${token}` +
      '\n\nThis link expires in 30 minutes. If you did not request it, ignore this email.';
  }
  return text;
}

// Notification delivery processor (§31.5) — real SMTP when configured.
// Unconfigured channels are marked FAILED (visible), never silently dropped.
export async function processNotificationDelivery(job: {
  data: {
    notificationId: string;
    channel: string;
    deliveryData?: Record<string, unknown>;
  };
}) {
  const channel = job.data.channel as 'IN_APP' | 'EMAIL' | 'PUSH' | 'SMS';
  const delivery = await prisma.notificationDelivery.findFirst({
    where: {
      notificationId: job.data.notificationId,
      channel: job.data.channel as never,
      status: { in: ['QUEUED', 'FAILED'] },
    },
  });
  if (!delivery || delivery.status === 'SENT') return;

  const notification = await prisma.notification.findUnique({
    where: { id: job.data.notificationId },
  });
  if (!notification) return;

  try {
    if (channel === 'EMAIL') {
      if (!env.SMTP_URL) throw new Error('SMTP_URL is not configured');
      const user = await prisma.user.findUnique({
        where: { id: notification.userId },
        select: { email: true },
      });
      if (!user) throw new Error('recipient no longer exists');
      const transport = nodemailer.createTransport(env.SMTP_URL);
      await transport.sendMail({
        from: env.SMTP_FROM,
        to: user.email,
        subject: notification.title,
        text: renderEmail(notification, job.data.deliveryData),
      });
    } else if (channel === 'PUSH') {
      const tokens = await prisma.deviceToken.findMany({
        where: { userId: notification.userId },
        select: { token: true },
      });
      await sendPush({
        tokens: tokens.map((row) => row.token),
        title: notification.title,
        body: 'You have a new update. Open the app for details.',
        data: { notificationId: notification.id },
      });
    } else if (channel === 'SMS') {
      const user = await prisma.user.findUnique({
        where: { id: notification.userId },
        select: { phone: true },
      });
      if (!user?.phone) throw new Error('recipient has no phone number');
      await sendSms({
        to: user.phone,
        message: 'You have a new update in Doctor Appointments. Open the app for details.',
      });
    }
    // IN_APP rows are already persisted at notify() time.

    await prisma.notificationDelivery.update({
      where: { id: delivery.id },
      data: { status: 'SENT', attempts: delivery.attempts + 1, sentAt: new Date(), error: null },
    });
  } catch (e) {
    const message = (e as Error).message;
    logger.warn(`delivery ${channel} failed for notification ${notification.id}: ${message}`);
    await prisma.notificationDelivery.update({
      where: { id: delivery.id },
      data: { status: 'FAILED', attempts: delivery.attempts + 1, error: message },
    });
  }
}

// Refund processor (§22.3 / §31): gateway call -> refund SUCCESS + payment
// REFUNDED (or PARTIALLY_REFUNDED) + patient notification. Failures are
// recorded on the refund row and retried with backoff (attempts: 3).
export async function processRefund(job: { data: { refundId: string } }) {
  const refund = await prisma.refund.findUnique({
    where: { id: job.data.refundId },
    include: { payment: true },
  });
  if (!refund || refund.status === 'SUCCESS') return; // idempotent replay
  if (!refund.payment) throw new Error(`refund ${refund.id} has no payment`);

  await prisma.refund.update({ where: { id: refund.id }, data: { status: 'PROCESSING' } });
  try {
    const result = await refundViaGateway({
      gateway: refund.payment.gateway,
      transactionId: refund.payment.transactionId,
      amount: refund.amount,
      reason: refund.reason,
    });
    await prisma.refund.update({
      where: { id: refund.id },
      data: { gatewayRefundId: result.gatewayRefundId, gatewayResponse: result.raw as never },
    });
    await refundService.markSuccess(refund.id);

    const patient = await prisma.patient.findUnique({
      where: { id: refund.payment.patientId },
      select: { userId: true },
    });
    if (patient) {
      await notify(
        patient.userId,
        'REFUND_SUCCESS',
        'Refund processed',
        'Your refund has been processed successfully.',
        { refundId: refund.id, amount: refund.amount },
      );
    }
    logger.info(`refund ${refund.id} settled via gateway (${result.gatewayRefundId})`);
  } catch (e) {
    const message = (e as Error).message;
    await prisma.refund.update({
      where: { id: refund.id },
      data: { status: 'FAILED', gatewayResponse: { error: message } },
    });
    throw e; // BullMQ retries with backoff, then the job shows as failed
  }
}

// Report export processor (§33.1): large exports run as jobs; the requesting
// admin is notified with a short-lived signed download URL when ready.
export async function processReportExport(job: {
  data: { adminUserId: string; from?: string; to?: string };
}) {
  const csv = await reportService.exportAppointmentsCsv(job.data.from, job.data.to, 50_000);
  const stored = await savePrivateFile({
    buffer: Buffer.from(csv, 'utf8'),
    originalName: 'appointments-export.csv',
    contentType: 'text/csv',
    folder: 'reports',
  });
  const download = await createPrivateFileUrl(stored.fileKey);
  await notify(
    job.data.adminUserId,
    'REPORT_EXPORT_READY',
    'Your report export is ready',
    `The appointments export finished. Open the link to download the CSV (the link expires in ${Math.round(download.expiresInMs / 60000)} minutes).`,
    { downloadUrl: download.url, sizeBytes: stored.sizeBytes },
  );
  logger.info(`report export ready: ${stored.fileKey}`);
}

let started = false;

const workers: Worker[] = [];
const schedulerQueues: Queue[] = [];

const trackWorker = (worker: Worker) => {
  workers.push(worker);
  return worker;
};

export async function startWorkers() {
  if (started) return;
  started = true;
  const connection = getRedis();

  trackWorker(new Worker('appointment-reminder', processReminder, { connection, concurrency: 5 }));
  trackWorker(new Worker('notification', processNotificationDelivery, { connection, concurrency: 5 }));
  trackWorker(new Worker('refund', processRefund, { connection, concurrency: 1 }));
  trackWorker(new Worker('report-generation', processReportExport, { connection, concurrency: 1 }));

  // Repeatable schedules (guide §20.4 hold cleanup every minute, §46.2
  // retention daily). BullMQ v6 uses job schedulers for cron-style repeats.
  const jobOptions: JobsOptions = {
    attempts: 3,
    backoff: { type: 'exponential', delay: 5000 },
  };

  const cleanup = new Queue('expired-hold-cleanup', { connection });
  schedulerQueues.push(cleanup);
  await cleanup.upsertJobScheduler(
    'hold-cleanup-every-minute',
    { pattern: '* * * * *' },
    { opts: jobOptions },
  );
  trackWorker(new Worker('expired-hold-cleanup', () => cleanExpiredHolds(), { connection, concurrency: 1 }));

  const retention = new Queue('retention', { connection });
  schedulerQueues.push(retention);
  await retention.upsertJobScheduler('retention-daily', { pattern: '0 3 * * *' }, { opts: jobOptions });
  trackWorker(new Worker('retention', () => purgeExpired(), { connection, concurrency: 1 }));

  logger.info(
    'BullMQ workers started (reminder, notification, refund, report, cleanup, retention)',
  );
}

export async function stopWorkers() {
  if (!started) return;
  started = false;
  await Promise.allSettled([
    ...workers.map((worker) => worker.close()),
    ...schedulerQueues.map((queue) => queue.close()),
  ]);
  workers.length = 0;
  schedulerQueues.length = 0;
  logger.info('BullMQ workers stopped');
}

export const REMINDER_OFFSETS_MS = [DAY_MS, 60 * 60 * 1000, 15 * 60 * 1000];