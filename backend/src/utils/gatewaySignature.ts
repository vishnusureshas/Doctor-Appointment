import crypto from 'crypto';
import { env } from '../config/env';

// Gateway signature helpers (guide §21.2). HMAC-SHA256 over the documented
// signing string; constant-time comparison — signatures are never compared
// with ===.

const hmac = (payload: string) =>
  crypto.createHmac('sha256', env.PAYMENT_WEBHOOK_SECRET ?? '').update(payload).digest('hex');

// Constant-time compare.
const safeEqual = (a: string, b: string) => {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
};

// Checkout-time signature over orderId + transaction id.
export function signatureMatches(input: { orderId: string; txnId: string; signature: string }) {
  return safeEqual(hmac(`${input.orderId}.${input.txnId}`), input.signature);
}

// Webhook signature over the exact raw request body. The webhook route is
// mounted with express.raw() (app.ts) so the bytes are preserved.
export function verifyWebhookSignature(rawBody: string | Buffer, headerSignature?: string) {
  if (!headerSignature || !env.PAYMENT_WEBHOOK_SECRET) return false;
  const body = typeof rawBody === 'string' ? rawBody : rawBody.toString('utf8');
  return safeEqual(hmac(body), headerSignature);
}

// Dev helper: compute the expected signature for manual testing.
export const devSign = (payload: string) => hmac(payload);
