import { describe, it, expect } from 'vitest';
import express from 'express';
import request from 'supertest';
import { createRateLimiter } from '../../src/middleware/rateLimit';

describe('rate limiter factory (§36)', () => {
  it('returns the standard error shape after the limit is exceeded', async () => {
    const app = express();
    app.get('/limited', createRateLimiter(60_000, 1), (_req, res) => {
      res.json({ ok: true });
    });

    const first = await request(app).get('/limited');
    expect(first.status).toBe(200);

    const second = await request(app).get('/limited');
    expect(second.status).toBe(429);
    expect(second.body).toEqual({
      success: false,
      message: 'Too many requests',
      code: 'RATE_LIMITED',
      errors: [],
    });
    expect(second.headers['ratelimit-limit']).toBe('1');
  });
});
