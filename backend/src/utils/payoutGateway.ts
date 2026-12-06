import { env } from '../config/env';
import { AppError } from './errors';

// Doctor payout gateway (guide §30). Amounts are integer minor units and are
// always derived from stored doctor_earnings rows, never from client input.
export type PayoutGatewayStatus = 'PAID' | 'PROCESSING' | 'FAILED';

export interface PayoutGatewayResult {
  payoutId: string;
  status: PayoutGatewayStatus;
  raw: unknown;
  simulated: boolean;
}

export interface PayoutGatewayInput {
  doctorId: string;
  amount: number;
  currency: string;
  referenceId: string;
  fundAccountId?: string | null;
}

export const isRazorpayxConfigured = () =>
  env.PAYOUT_PROVIDER === 'razorpayx' &&
  Boolean(env.PAYOUT_KEY_ID && env.PAYOUT_KEY_SECRET && env.PAYOUT_ACCOUNT_NUMBER);

export function mapPayoutStatus(status: unknown): PayoutGatewayStatus {
  switch (String(status ?? '').toLowerCase()) {
    case 'processed':
    case 'paid':
    case 'success':
      return 'PAID';
    case 'failed':
    case 'cancelled':
    case 'canceled':
    case 'reversed':
    case 'rejected':
      return 'FAILED';
    default:
      return 'PROCESSING';
  }
}

const basicAuth = () =>
  `Basic ${Buffer.from(`${env.PAYOUT_KEY_ID}:${env.PAYOUT_KEY_SECRET}`).toString('base64')}`;

export async function payoutViaGateway(input: PayoutGatewayInput): Promise<PayoutGatewayResult> {
  if (env.PAYOUT_PROVIDER === 'manual') {
    return {
      payoutId: `manual_${input.referenceId}`,
      status: 'PAID',
      raw: { simulated: true, provider: 'manual' },
      simulated: true,
    };
  }

  if (!isRazorpayxConfigured()) {
    throw new AppError(
      503,
      'PAYOUT_NOT_CONFIGURED',
      'Payout gateway credentials are not configured',
    );
  }
  if (!input.fundAccountId) {
    throw new AppError(
      400,
      'PAYOUT_ACCOUNT_MISSING',
      'Doctor payout fund account is not configured',
    );
  }

  const response = await fetch(`${env.PAYOUT_API_BASE}/payouts`, {
    method: 'POST',
    headers: {
      Authorization: basicAuth(),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      account_number: env.PAYOUT_ACCOUNT_NUMBER,
      fund_account_id: input.fundAccountId,
      amount: input.amount,
      currency: input.currency,
      mode: env.PAYOUT_MODE,
      purpose: 'payout',
      queue_if_low_balance: true,
      reference_id: input.referenceId,
      narration: 'Doctor payout',
    }),
    signal: AbortSignal.timeout(20_000),
  });

  const raw = (await response.json().catch(() => ({}))) as {
    id?: string;
    status?: string;
    error?: { description?: string };
  };

  if (!response.ok || !raw.id) {
    throw new AppError(
      502,
      'PAYOUT_GATEWAY_ERROR',
      raw.error?.description ?? `Payout gateway rejected the transfer (HTTP ${response.status})`,
    );
  }

  return {
    payoutId: raw.id,
    status: mapPayoutStatus(raw.status),
    raw,
    simulated: false,
  };
}

export async function fetchPayoutStatus(payoutId: string): Promise<PayoutGatewayResult> {
  if (env.PAYOUT_PROVIDER === 'manual') {
    return {
      payoutId,
      status: 'PAID',
      raw: { simulated: true, provider: 'manual' },
      simulated: true,
    };
  }
  if (!isRazorpayxConfigured()) {
    throw new AppError(
      503,
      'PAYOUT_NOT_CONFIGURED',
      'Payout gateway credentials are not configured',
    );
  }

  const response = await fetch(`${env.PAYOUT_API_BASE}/payouts/${encodeURIComponent(payoutId)}`, {
    method: 'GET',
    headers: { Authorization: basicAuth() },
    signal: AbortSignal.timeout(15_000),
  });
  const raw = (await response.json().catch(() => ({}))) as {
    id?: string;
    status?: string;
    error?: { description?: string };
  };
  if (!response.ok) {
    throw new AppError(
      502,
      'PAYOUT_GATEWAY_ERROR',
      raw.error?.description ?? `Payout status lookup failed (HTTP ${response.status})`,
    );
  }
  return {
    payoutId: raw.id ?? payoutId,
    status: mapPayoutStatus(raw.status),
    raw,
    simulated: false,
  };
}
