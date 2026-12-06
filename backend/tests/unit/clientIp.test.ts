import { describe, it, expect } from 'vitest';
import express from 'express';
import request from 'supertest';
import { clientIp } from '../../src/middleware/clientIp';

const appWithClientIp = () => {
  const app = express();
  app.use(clientIp);
  app.get('/ip', (req, res) => res.json({ ip: req.clientIp }));
  return app;
};

describe('clientIp middleware', () => {
  it('prefers the Netlify client header', async () => {
    const res = await request(appWithClientIp())
      .get('/ip')
      .set('x-nf-client-connection-ip', '203.0.113.9');
    expect(res.body.ip).toBe('203.0.113.9');
  });

  it('uses the first valid address from a comma-separated header', async () => {
    const res = await request(appWithClientIp())
      .get('/ip')
      .set('cf-connecting-ip', '198.51.100.4, 10.0.0.1');
    expect(res.body.ip).toBe('198.51.100.4');
  });

  it('ignores an invalid spoofed value and falls back to req.ip', async () => {
    const res = await request(appWithClientIp())
      .get('/ip')
      .set('x-nf-client-connection-ip', 'not-an-ip');
    expect(['127.0.0.1', '::ffff:127.0.0.1']).toContain(res.body.ip);
  });
});
