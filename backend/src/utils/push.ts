import { env } from '../config/env';

export interface PushResult {
  success: number;
  failure: number;
  raw: unknown;
}

export const isPushConfigured = () => Boolean(env.FCM_SERVER_KEY);

export async function sendPush(input: {
  tokens: string[];
  title: string;
  body: string;
  data?: Record<string, string>;
}): Promise<PushResult> {
  if (!isPushConfigured()) {
    throw new Error('FCM_SERVER_KEY is not configured');
  }
  if (!input.tokens.length) {
    throw new Error('no device token registered for user');
  }

  const response = await fetch('https://fcm.googleapis.com/fcm/send', {
    method: 'POST',
    headers: {
      Authorization: `key=${env.FCM_SERVER_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      registration_ids: input.tokens,
      priority: 'high',
      notification: {
        title: input.title,
        body: input.body,
        sound: 'default',
      },
      data: input.data ?? {},
    }),
    signal: AbortSignal.timeout(15_000),
  });

  const raw = (await response.json().catch(() => ({}))) as {
    success?: number;
    failure?: number;
    results?: Array<{ error?: string }>;
  };
  if (!response.ok) {
    throw new Error(`Push provider rejected the message (HTTP ${response.status})`);
  }

  const success = Number(raw.success ?? 0);
  const failure = Number(raw.failure ?? 0);
  if (success === 0) {
    const reason = raw.results?.find((result) => result.error)?.error ?? 'all device tokens failed';
    throw new Error(`Push delivery failed: ${reason}`);
  }
  return { success, failure, raw };
}
