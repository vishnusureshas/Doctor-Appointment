import { prisma } from '../config/prisma';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { AppError, Errors } from '../utils/errors';
import { audit } from '../utils/audit';
import { calculateRefund } from '../utils/refund';
import { apptInstant } from '../utils/timezone';
import { getSetting } from './settings.service';
import type { Prisma } from '@prisma/client';

// Refund service (guide §22.2) — idempotent via a deterministic key.

export const refundService = {
  async createRefund(
    tx: Prisma.TransactionClient,
    paymentId: string,
    appointmentId: string | null,
    amount: number,
    reason: string,
    currency = 'INR',
    actorId?: string,
  ) {
    const idempotencyKey = `refund_${paymentId}_${amount}`;

    // Prevent duplicate refunds (doc §35).
    const existing = await tx.refund.findUnique({ where: { idempotencyKey } });
    if (existing) return existing;

    const payment = await tx.payment.findUnique({ where: { id: paymentId } });
    if (!payment) throw new AppError(404, 'NOT_FOUND', 'Payment not found');
    if (amount <= 0 || amount > payment.amount) {
      throw new AppError(422, 'REFUND_AMOUNT_INVALID', 'Invalid refund amount');
    }

    const refund = await tx.refund.create({
      data: { paymentId, appointmentId, amount, reason, status: 'PENDING', idempotencyKey, currency },
    });
    await tx.payment.update({ where: { id: paymentId }, data: { status: 'REFUND_PENDING' } });
    await audit(
      {
        actorId: actorId ?? null,
        action: 'REFUND_REQUESTED',
        resource: `payment_${paymentId}`,
        resourceId: paymentId,
        newValue: { refundId: refund.id, amount, reason },
      },
      tx,
    );

    // Gateway dispatch happens AFTER the caller's transaction commits (§31/
    // §50.3) — see `enqueue` below and `appointmentService.cancel`.
    return refund;
  },

  // Fire-and-forget (§50.3): never block the caller on Redis/BullMQ. The
  // worker (jobs/processors.ts) settles the refund with the gateway.
  enqueue(refundId: string) {
    if (env.NODE_ENV === 'test') return;
    void import('../jobs/queues')
      .then(({ refundQueue }) =>
        refundQueue.add(
          'process',
          { refundId },
          { attempts: 3, backoff: { type: 'exponential', delay: 10000 } },
        ),
      )
      .catch((e: unknown) => logger.warn(`refund enqueue failed: ${(e as Error).message}`));
  },

  // Admin retry of a failed/stuck refund (§49: POST /admin/refunds/:id/retry).
  async retry(adminId: string, refundId: string) {
    const refund = await prisma.refund.findUnique({ where: { id: refundId } });
    if (!refund) throw Errors.notFound('Refund');
    if (refund.status === 'SUCCESS') throw Errors.invalidTransition();

    const updated = await prisma.refund.update({
      where: { id: refundId },
      data: { status: 'PENDING' },
    });
    await audit({
      actorId: adminId,
      action: 'REFUND_RETRIED',
      resource: `refund_${refundId}`,
      resourceId: refundId,
      oldValue: { status: refund.status },
      newValue: { status: 'PENDING' },
    });
    this.enqueue(refundId);
    return updated;
  },

  // Called after gateway confirmation (or for manual admin approval in dev).
  async markSuccess(refundId: string) {
    return prisma.$transaction(async (tx) => {
      const refund = await tx.refund.update({
        where: { id: refundId },
        data: { status: 'SUCCESS', processedAt: new Date() },
      });
      const payment = await tx.payment.findUnique({ where: { id: refund.paymentId } });
      if (payment) {
        const succeeded = await tx.refund.aggregate({
          where: { paymentId: payment.id, status: 'SUCCESS' },
          _sum: { amount: true },
        });
        const total = succeeded._sum.amount ?? 0;
        await tx.payment.update({
          where: { id: payment.id },
          data: { status: total >= payment.amount ? 'REFUNDED' : 'PARTIALLY_REFUNDED' },
        });
      }
      return refund;
    });
  },

  // Patient-initiated refund request (doc §2.1 "request eligible refund").
  // Only cancelled appointments are eligible; the amount follows the same
  // configurable cancellation policy that governs automatic cancel refunds.
  // Idempotent: if the cancellation already produced a refund, it is returned.
  async requestRefund(
    patientId: string,
    userId: string,
    input: { appointmentId: string; reason?: string },
  ) {
    const appointment = await prisma.appointment.findUnique({
      where: { id: input.appointmentId },
      include: { payment: true },
    });
    if (!appointment || appointment.patientId !== patientId) throw Errors.notFound('Appointment');
    if (!appointment.status.startsWith('CANCELLED_')) {
      throw new AppError(
        409,
        'REFUND_NOT_ELIGIBLE',
        'Refunds can only be requested for cancelled appointments',
      );
    }

    const payment = appointment.payment;
    if (!payment || payment.status !== 'SUCCESS') {
      throw new AppError(409, 'REFUND_NOT_ELIGIBLE', 'Payment is not eligible for a refund');
    }

    const policy = await getSetting<{ hours24: number; hours12: number }>('refund_policy', {
      hours24: 100,
      hours12: 50,
    });
    const cancelledAt = appointment.cancelledAt ?? new Date();
    const hoursToAppt = (apptInstant(appointment).getTime() - cancelledAt.getTime()) / 36e5;
    // Doctor/admin cancellations are always refunded in full (doc §28).
    const cancelledByRole = appointment.cancelledBy
      ? (
          await prisma.user.findUnique({
            where: { id: appointment.cancelledBy },
            select: { role: true },
          })
        )?.role
      : null;
    const fullRefund =
      cancelledByRole === 'DOCTOR' ||
      cancelledByRole === 'ADMIN' ||
      cancelledByRole === 'SUPER_ADMIN';
    const amount = fullRefund
      ? payment.amount
      : calculateRefund(policy, payment.amount, hoursToAppt);
    if (amount <= 0) {
      throw new AppError(
        409,
        'REFUND_NOT_ELIGIBLE',
        'No refund is due under the cancellation policy',
      );
    }

    return prisma.$transaction((tx) =>
      this.createRefund(
        tx,
        payment.id,
        appointment.id,
        amount,
        input.reason ?? 'Patient refund request',
        payment.currency,
        userId,
      ),
    );
  },

  async list(filter: { patientId?: string; paymentId?: string } = {}, page = 1, limit = 20) {
    const where = {
      ...(filter.paymentId ? { paymentId: filter.paymentId } : {}),
      ...(filter.patientId ? { payment: { patientId: filter.patientId } } : {}),
    };
    const [data, total] = await prisma.$transaction([
      prisma.refund.findMany({
        where,
        orderBy: { requestedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.refund.count({ where }),
    ]);
    return { data, total };
  },
};
