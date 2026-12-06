import { prisma } from '../config/prisma';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { Errors } from '../utils/errors';
import { signatureMatches, devSign, verifyWebhookSignature } from '../utils/gatewaySignature';
import {
  createRazorpayOrder,
  normalizePaymentWebhook,
  verifyRazorpayCheckoutSignature,
} from '../utils/razorpay';
import { appointmentService } from './appointment.service';
import { notify } from './notification.service';

// §31.1: PAYMENT_FAILED is dispatched as an in-app notification (queue
// dispatch inside notify() is already fire-and-forget).
async function notifyPaymentFailed(patientId: string, orderId: string) {
  const patient = await prisma.patient.findUnique({
    where: { id: patientId },
    select: { userId: true },
  });
  if (!patient) return;
  await notify(
    patient.userId,
    'PAYMENT_FAILED',
    'Payment failed',
    'Your payment could not be processed. No appointment was confirmed — please try again.',
    { orderId },
  ).catch((e: unknown) => logger.warn(`PAYMENT_FAILED notify failed: ${(e as Error).message}`));
}

// Payment service (guide §21) — amounts are always server-side; the gateway
// payload is never trusted for money values (§1.3, §21.3).

export const paymentService = {
  async createOrder(patientId: string, paymentId: string) {
    const payment = await prisma.payment.findUnique({ where: { id: paymentId } });
    if (!payment || payment.patientId !== patientId) throw Errors.notFound('Payment');
    if (!['CREATED', 'PENDING', 'FAILED'].includes(payment.status)) {
      throw Errors.paymentFailed();
    }
    // A failed attempt may be retried while its hold is still active (plan
    // §13 failure states). The hold/availability check remains authoritative
    // at verification time.
    if (payment.status === 'FAILED') {
      await prisma.payment.update({ where: { id: payment.id }, data: { status: 'PENDING' } });
    }
    if (env.PAYMENT_MODE === 'test_sandbox') {
      const txnId = `sandbox_${payment.id}`;
      return {
        gateway: env.PAYMENT_GATEWAY,
        mode: env.PAYMENT_MODE,
        orderId: payment.orderId,
        internalOrderId: payment.orderId,
        amount: payment.amount,
        currency: payment.currency,
        keyId: env.PAYMENT_KEY_ID || undefined,
        sandbox: { txnId, signature: devSign(`${payment.orderId}.${txnId}`) },
      };
    }

    if (env.PAYMENT_GATEWAY !== 'razorpay') {
      throw Errors.paymentFailed();
    }

    let gatewayOrderId = payment.gatewayOrderId;
    if (!gatewayOrderId) {
      const created = await createRazorpayOrder({
        amount: payment.amount,
        currency: payment.currency,
        receipt: payment.id,
        notes: {
          paymentId: payment.id,
          internalOrderId: payment.orderId,
        },
      });
      gatewayOrderId = created.id;
      await prisma.payment.update({
        where: { id: payment.id },
        data: {
          gatewayOrderId,
          status: 'PENDING',
          gatewayPayload: created.raw as never,
        },
      });
    }

    return {
      gateway: env.PAYMENT_GATEWAY,
      mode: env.PAYMENT_MODE,
      orderId: gatewayOrderId,
      internalOrderId: payment.orderId,
      amount: payment.amount,
      currency: payment.currency,
      keyId: env.PAYMENT_KEY_ID,
    };
  },

  async verify(
    patientId: string,
    paymentId: string,
    input: { txnId: string; signature: string },
  ) {
    const payment = await prisma.payment.findUnique({ where: { id: paymentId } });
    if (!payment || payment.patientId !== patientId) throw Errors.notFound('Payment');

    // Verify gateway signature server-side (never trust the client amount).
    const valid =
      env.PAYMENT_MODE === 'test_sandbox'
        ? signatureMatches({
            orderId: payment.orderId,
            txnId: input.txnId,
            signature: input.signature,
          })
        : verifyRazorpayCheckoutSignature({
            orderId: payment.gatewayOrderId ?? '',
            paymentId: input.txnId,
            signature: input.signature,
          });
    if (!valid) {
      // Record the failure and notify before rejecting (§31.1).
      await prisma.payment.update({ where: { id: payment.id }, data: { status: 'FAILED' } });
      await notifyPaymentFailed(payment.patientId, payment.orderId);
      throw Errors.paymentFailed();
    }

    return appointmentService.confirmAppointment(
      payment.gatewayOrderId ?? payment.orderId,
      input.txnId,
      { verified: true },
    );
  },

  // Idempotent webhook processing (§21.4). Returns 'deduplicated' for replays.
  async handleWebhook(
    rawBody: string | Buffer,
    body: Record<string, unknown>,
    signature: string,
    headerEventId?: string,
  ) {
    if (!verifyWebhookSignature(rawBody, signature)) {
      throw Errors.paymentFailed();
    }

    const event = normalizePaymentWebhook(body, headerEventId);
    if (!event.eventId) {
      throw Errors.validation([{ path: ['event_id'], message: 'Missing event id' }]);
    }

    const seen = await prisma.paymentWebhookEvent.findUnique({
      where: { eventId: event.eventId },
    });
    if (seen) return { deduplicated: true as const };

    await prisma.$transaction(async (tx) => {
      await tx.paymentWebhookEvent.create({
        data: {
          gateway: env.PAYMENT_GATEWAY,
          eventId: event.eventId,
          eventType: event.eventType,
          payload: body as never,
        },
      });
      if (event.captured) {
        await appointmentService.confirmAppointment(
          event.orderId,
          event.transactionId || event.eventId,
          body,
        );
      } else if (event.failed) {
        await tx.payment.updateMany({
          where: {
            OR: [{ orderId: event.orderId }, { gatewayOrderId: event.orderId }],
          },
          data: { status: 'FAILED' },
        });
      }
    });

    if (event.failed && event.orderId) {
      const failed = await prisma.payment.findFirst({
        where: { OR: [{ orderId: event.orderId }, { gatewayOrderId: event.orderId }] },
      });
      if (failed) await notifyPaymentFailed(failed.patientId, failed.orderId);
    }
    return { deduplicated: false as const };
  },

  async getForActor(paymentId: string, actor: { userId: string; role: string; profileId?: string }) {
    const payment = await prisma.payment.findUnique({
      where: { id: paymentId },
      include: { appointment: { select: { id: true, status: true } } },
    });
    if (!payment) throw Errors.notFound('Payment');
    if (actor.role === 'PATIENT' && payment.patientId !== actor.profileId) throw Errors.forbidden();
    if (actor.role === 'DOCTOR' && payment.doctorId !== actor.profileId) throw Errors.forbidden();
    // ADMIN/SUPER_ADMIN pass (permission gate applies on admin routes).
    return payment;
  },
};
