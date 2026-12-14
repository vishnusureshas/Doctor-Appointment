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

    // Fully discounted (zero-payable) bookings never touch the gateway:
    // confirm immediately so the patient is not stuck on a ₹0 checkout.
    if (payment.amount === 0) {
      const appointmentId = await appointmentService.confirmAppointment(
        payment.orderId,
        `free_${payment.id}`,
        { free: true },
      );
      return {
        gateway: env.PAYMENT_GATEWAY,
        mode: 'free' as const,
        orderId: payment.orderId,
        internalOrderId: payment.orderId,
        amount: 0,
        currency: payment.currency,
        appointmentId,
      };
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

    // Idempotent: a webhook may have confirmed this payment already. Never let
    // a late/stale checkout callback downgrade a SUCCESS payment to FAILED.
    if (payment.status === 'SUCCESS') return payment.appointmentId ?? '';
    if (['REFUND_PENDING', 'REFUNDED', 'PARTIALLY_REFUNDED'].includes(payment.status)) {
      throw Errors.paymentFailed();
    }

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

    // Record the event first (outside the payment confirmation transaction) so
    // a duplicate delivery collides on the unique event id instead of taking
    // the nested-transaction path. A true concurrent duplicate is deduped.
    try {
      await prisma.paymentWebhookEvent.create({
        data: {
          gateway: env.PAYMENT_GATEWAY,
          eventId: event.eventId,
          eventType: event.eventType,
          payload: body as never,
        },
      });
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code === 'P2002' || code === '23505') return { deduplicated: true as const };
      throw e;
    }

    try {
      if (event.captured) {
        if (!event.orderId) {
          throw Errors.validation([{ path: ['order_id'], message: 'Missing order id' }]);
        }
        await appointmentService.confirmAppointment(
          event.orderId,
          event.transactionId || event.eventId,
          body,
        );
      } else if (event.failed) {
        await prisma.payment.updateMany({
          where: {
            OR: [{ orderId: event.orderId }, { gatewayOrderId: event.orderId }],
          },
          data: { status: 'FAILED' },
        });
      }
    } catch (e) {
      // Allow the gateway to retry this event: remove the dedupe marker.
      await prisma.paymentWebhookEvent
        .deleteMany({ where: { eventId: event.eventId } })
        .catch(() => undefined);
      throw e;
    }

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
