// Gateway refund call (guide §22.3). Always server-side; amounts are integer
// minor units and never recomputed from client input (§1.3).
import { env } from '../config/env';
import { AppError } from './errors';

export interface GatewayRefundResult {
  gatewayRefundId: string;
  raw: unknown;
  simulated: boolean;
}

export async function refundViaGateway(input: {
  gateway: string;
  transactionId: string | null;
  amount: number;
  reason?: string | null;
}): Promise<GatewayRefundResult> {
  const configured =
    input.gateway === 'razorpay' && !!env.PAYMENT_KEY_ID && !!env.PAYMENT_KEY_SECRET && !!input.transactionId;

  if (!configured) {
    // Dev/test without gateway credentials: settle locally so cancellation →
    // refund flows stay end-to-end testable. Production always has keys set.
    return { gatewayRefundId: `dev_${Date.now()}`, raw: { simulated: true }, simulated: true };
  }

  const res = await fetch(`https://api.razorpay.com/v1/payments/${input.transactionId}/refund`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${env.PAYMENT_KEY_ID}:${env.PAYMENT_KEY_SECRET}`).toString('base64')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: input.amount,
      speed: 'optimum',
      ...(input.reason ? { reason: input.reason.slice(0, 100) } : {}),
    }),
    signal: AbortSignal.timeout(15_000),
  });

  const raw = (await res.json().catch(() => ({}))) as { id?: string };
  if (!res.ok) {
    throw new AppError(400, 'REFUND_FAILED', `Gateway refund rejected (HTTP ${res.status})`);
  }
  return { gatewayRefundId: String(raw.id ?? ''), raw, simulated: false };
}