import crypto from 'crypto';
import { env } from '../config/env';
import { AppError } from './errors';

export interface RazorpayOrderResult {
  id: string;
  amount: number;
  currency: string;
  receipt?: string;
  status?: string;
  raw: unknown;
}

export const isRazorpayConfigured = () =>
  Boolean(env.PAYMENT_KEY_ID && env.PAYMENT_KEY_SECRET);

const basicAuth = () =>
  `Basic ${Buffer.from(`${env.PAYMENT_KEY_ID}:${env.PAYMENT_KEY_SECRET}`).toString('base64')}`;

export async function createRazorpayOrder(input: {
  amount: number;
  currency: string;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<RazorpayOrderResult> {
  if (!isRazorpayConfigured()) {
    throw new AppError(
      503,
      'PAYMENT_NOT_CONFIGURED',
      'Payment gateway credentials are not configured',
    );
  }

  const response = await fetch(`${env.RAZORPAY_API_BASE}/orders`, {
    method: 'POST',
    headers: {
      Authorization: basicAuth(),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: input.amount,
      currency: input.currency,
      receipt: input.receipt,
      ...(input.notes ? { notes: input.notes } : {}),
      payment_capture: 1,
    }),
    signal: AbortSignal.timeout(15_000),
  });

  const raw = (await response.json().catch(() => ({}))) as {
    id?: string;
    amount?: number;
    currency?: string;
    receipt?: string;
    status?: string;
    error?: { description?: string };
  };

  if (!response.ok || !raw.id) {
    throw new AppError(
      502,
      'PAYMENT_GATEWAY_ERROR',
      raw.error?.description ?? `Payment gateway rejected the order (HTTP ${response.status})`,
    );
  }

  return {
    id: raw.id,
    amount: Number(raw.amount ?? input.amount),
    currency: raw.currency ?? input.currency,
    receipt: raw.receipt,
    status: raw.status,
    raw,
  };
}

const hmac = (secret: string, payload: string) =>
  crypto.createHmac('sha256', secret).update(payload).digest('hex');

const safeEqual = (a: string, b: string) => {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
};

export const razorpayCheckoutSignature = (
  orderId: string,
  paymentId: string,
  secret = env.PAYMENT_KEY_SECRET,
) => hmac(secret, `${orderId}|${paymentId}`);

export function verifyRazorpayCheckoutSignature(input: {
  orderId: string;
  paymentId: string;
  signature: string;
  secret?: string;
}) {
  const secret = input.secret ?? env.PAYMENT_KEY_SECRET;
  if (!secret || !input.orderId || !input.paymentId || !input.signature) return false;
  return safeEqual(razorpayCheckoutSignature(input.orderId, input.paymentId, secret), input.signature);
}

export function verifyRazorpayWebhookSignature(
  rawBody: string | Buffer,
  signature?: string,
  secret = env.PAYMENT_WEBHOOK_SECRET,
) {
  if (!signature || !secret) return false;
  const body = typeof rawBody === 'string' ? rawBody : rawBody.toString('utf8');
  return safeEqual(hmac(secret, body), signature);
}

export interface NormalizedPaymentEvent {
  eventId: string;
  eventType: string;
  orderId: string;
  transactionId: string;
  captured: boolean;
  failed: boolean;
}

export function normalizePaymentWebhook(
  body: Record<string, unknown>,
  headerEventId?: string,
): NormalizedPaymentEvent {
  const root = body as {
    event?: unknown;
    type?: unknown;
    event_id?: unknown;
    id?: unknown;
    order_id?: unknown;
    transaction_id?: unknown;
    txn_id?: unknown;
    payload?: { payment?: { entity?: Record<string, unknown> }; order?: { entity?: Record<string, unknown> } };
  };

  const paymentEntity = root.payload?.payment?.entity;
  const orderEntity = root.payload?.order?.entity;
  const eventType = String(root.event ?? root.type ?? '');
  const orderId = String(
    paymentEntity?.order_id ?? orderEntity?.id ?? root.order_id ?? '',
  );
  const transactionId = String(
    paymentEntity?.id ?? root.transaction_id ?? root.txn_id ?? '',
  );
  const eventId = String(
    headerEventId ??
      root.event_id ??
      root.id ??
      `${eventType}:${orderId}:${transactionId}`,
  );

  return {
    eventId,
    eventType,
    orderId,
    transactionId,
    captured: eventType === 'payment.captured' || eventType === 'payment.succeeded' || eventType === 'order.paid',
    failed: eventType === 'payment.failed',
  };
}
