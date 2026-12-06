import { describe, it, expect, beforeEach } from 'vitest';
import { api, tokenFor, authHeader } from '../helpers/app';
import { resetDb, createPatient } from '../helpers/db';
import { prisma } from '../../src/config/prisma';

describe('DEVICE TOKENS (§31)', () => {
  beforeEach(resetDb);

  it('registers, updates and removes a device token for the owner', async () => {
    const { user } = await createPatient();
    const header = authHeader(tokenFor({ id: user.id, role: 'PATIENT' }));
    const token = `device-token-${Date.now()}-abcdefghij`;

    const created = await api()
      .post('/api/v1/notifications/device-tokens')
      .set(header)
      .send({ token, platform: 'IOS' });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ userId: user.id, token, platform: 'IOS' });

    const updated = await api()
      .post('/api/v1/notifications/device-tokens')
      .set(header)
      .send({ token, platform: 'WEB' });
    expect(updated.status).toBe(201);
    expect(updated.body.data.platform).toBe('WEB');

    const removed = await api()
      .delete(`/api/v1/notifications/device-tokens/${encodeURIComponent(token)}`)
      .set(header);
    expect(removed.status).toBe(200);
    expect(await prisma.deviceToken.count({ where: { token } })).toBe(0);
  });

  it('rejects taking over another user device token', async () => {
    const owner = await createPatient();
    const other = await createPatient();
    const token = `device-token-${Date.now()}-owner`;

    await api()
      .post('/api/v1/notifications/device-tokens')
      .set(authHeader(tokenFor({ id: owner.user.id, role: 'PATIENT' })))
      .send({ token })
      .expect(201);

    const stolen = await api()
      .post('/api/v1/notifications/device-tokens')
      .set(authHeader(tokenFor({ id: other.user.id, role: 'PATIENT' })))
      .send({ token });
    expect(stolen.status).toBe(403);
  });
});
