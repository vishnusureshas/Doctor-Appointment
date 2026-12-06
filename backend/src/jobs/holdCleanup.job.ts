import { prisma } from '../config/prisma';
import { logger } from '../config/logger';

// Hold cleanup (guide §20.4 / doc §25): expire stale holds and unpaid
// pending-payment appointments so slots are released.

export async function cleanExpiredHolds() {
  const holds = await prisma.appointmentHold.updateMany({
    where: { status: 'ACTIVE', holdExpiresAt: { lt: new Date() } },
    data: { status: 'EXPIRED' },
  });
  const appts = await prisma.appointment.updateMany({
    where: { status: 'PENDING_PAYMENT', createdAt: { lt: new Date(Date.now() - 15 * 60 * 1000) } },
    data: { status: 'EXPIRED' },
  });
  if (holds.count || appts.count) {
    logger.info(`hold cleanup: expired ${holds.count} holds, ${appts.count} appointments`);
  }
  return { holds: holds.count, appointments: appts.count };
}

// Retention purge (guide §46.2) — scheduled daily.
const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);

export async function purgeExpired() {
  const now = new Date();
  await prisma.passwordResetToken.deleteMany({ where: { expiresAt: { lt: now } } });
  await prisma.emailVerificationToken.deleteMany({ where: { expiresAt: { lt: now } } });
  await prisma.refreshSession.deleteMany({ where: { expiresAt: { lt: now } } });
  await prisma.notification.deleteMany({ where: { createdAt: { lt: daysAgo(180) } } });
}
