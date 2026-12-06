import { describe, it, expect, afterEach, vi } from 'vitest';
import { env } from '../../src/config/env';
import { sendPush } from '../../src/utils/push';
import { sendSms } from '../../src/utils/sms';

const original = {
  SMS_PROVIDER: env.SMS_PROVIDER,
  TWILIO_ACCOUNT_SID: env.TWILIO_ACCOUNT_SID,
  TWILIO_AUTH_TOKEN: env.TWILIO_AUTH_TOKEN,
  TWILIO_FROM: env.TWILIO_FROM,
  FCM_SERVER_KEY: env.FCM_SERVER_KEY,
};

afterEach(() => {
  Object.assign(env, original);
  vi.unstubAllGlobals();
});

describe('external notification delivery (§31)', () => {
  it('sends SMS through Twilio with generic payloads', async () => {
    env.SMS_PROVIDER = 'twilio';
    env.TWILIO_ACCOUNT_SID = 'AC123';
    env.TWILIO_AUTH_TOKEN = 'secret';
    env.TWILIO_FROM = '+15550001111';
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ sid: 'SM123', status: 'queued' }), { status: 201 }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await sendSms({ to: '+15550002222', message: 'Appointment update' });
    expect(result).toMatchObject({ messageId: 'SM123', status: 'queued' });

    const body = fetchMock.mock.calls[0][1].body as URLSearchParams;
    expect(body.get('To')).toBe('+15550002222');
    expect(body.get('Body')).toBe('Appointment update');
  });

  it('sends push through FCM and rejects when every token fails', async () => {
    env.FCM_SERVER_KEY = 'fcm-test-key';
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: 1, failure: 0 }), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: 0, failure: 1, results: [{ error: 'NotRegistered' }] }), {
          status: 200,
        }),
      );
    vi.stubGlobal('fetch', fetchMock);

    const result = await sendPush({
      tokens: ['token-1'],
      title: 'Update',
      body: 'Open the app',
      data: { notificationId: 'n1' },
    });
    expect(result).toMatchObject({ success: 1, failure: 0 });

    await expect(
      sendPush({ tokens: ['token-2'], title: 'Update', body: 'Open the app' }),
    ).rejects.toThrow('NotRegistered');
  });
});
