import { env } from '../config/env';

export const isSmsConfigured = () =>
  env.SMS_PROVIDER === 'twilio' &&
  Boolean(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM);

export async function sendSms(input: { to: string; message: string }) {
  if (!isSmsConfigured()) {
    throw new Error('SMS provider is not configured');
  }

  const sid = env.TWILIO_ACCOUNT_SID;
  const response = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${sid}:${env.TWILIO_AUTH_TOKEN}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        To: input.to,
        From: env.TWILIO_FROM,
        Body: input.message,
      }),
      signal: AbortSignal.timeout(15_000),
    },
  );

  const raw = (await response.json().catch(() => ({}))) as {
    sid?: string;
    status?: string;
    message?: string;
  };
  if (!response.ok) {
    throw new Error(raw.message ?? `SMS provider rejected the message (HTTP ${response.status})`);
  }
  return { messageId: raw.sid ?? '', status: raw.status ?? 'queued', raw };
}
