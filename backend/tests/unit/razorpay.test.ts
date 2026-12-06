import { describe, it, expect } from 'vitest';
import crypto from 'crypto';
import {
  normalizePaymentWebhook,
  razorpayCheckoutSignature,
  verifyRazorpayCheckoutSignature,
  verifyRazorpayWebhookSignature,
} from '../../src/utils/razorpay';

const secret = 'test_key_secret';
const hmac = (payload: string) =>
  crypto.createHmac('sha256', secret).update(payload).digest('hex');

describe('Razorpay gateway helpers (§21)', () => {
  it('verifies the checkout signature over order|payment', () => {
    const signature = hmac('order_123|pay_456');
    expect(razorpayCheckoutSignature('order_123', 'pay_456', secret)).toBe(signature);
    expect(
      verifyRazorpayCheckoutSignature({
        orderId: 'order_123',
        paymentId: 'pay_456',
        signature,
        secret,
      }),
    ).toBe(true);
    expect(
      verifyRazorpayCheckoutSignature({
        orderId: 'order_123',
        paymentId: 'pay_456',
        signature: 'bad',
        secret,
      }),
    ).toBe(false);
  });

  it('verifies the webhook signature over the exact raw body', () => {
    const raw = JSON.stringify({ event: 'payment.captured', order_id: 'order_123' });
    const signature = hmac(raw);
    expect(verifyRazorpayWebhookSignature(raw, signature, secret)).toBe(true);
    expect(verifyRazorpayWebhookSignature(`${raw} `, signature, secret)).toBe(false);
  });

  it('normalizes a nested Razorpay webhook payload', () => {
    const event = normalizePaymentWebhook(
      {
        event: 'payment.captured',
        payload: {
          payment: {
            entity: { id: 'pay_456', order_id: 'order_123' },
          },
        },
      },
      'evt_header_1',
    );

    expect(event).toMatchObject({
      eventId: 'evt_header_1',
      eventType: 'payment.captured',
      orderId: 'order_123',
      transactionId: 'pay_456',
      captured: true,
      failed: false,
    });
  });

  it('normalizes an order.paid payload that only carries the order entity', () => {
    const event = normalizePaymentWebhook({
      event: 'order.paid',
      payload: { order: { entity: { id: 'order_123' } } },
    });

    expect(event).toMatchObject({
      eventType: 'order.paid',
      orderId: 'order_123',
      captured: true,
    });
  });

  it('normalizes the flat sandbox payload used by local tests', () => {
    const event = normalizePaymentWebhook({
      event_id: 'evt_1',
      event: 'payment.failed',
      order_id: 'ord_local',
      transaction_id: 'txn_1',
    });

    expect(event).toMatchObject({
      eventId: 'evt_1',
      eventType: 'payment.failed',
      orderId: 'ord_local',
      transactionId: 'txn_1',
      captured: false,
      failed: true,
    });
  });
});
