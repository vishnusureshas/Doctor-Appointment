import request from 'supertest';
import { app } from '../../src/app';
import { signAccess } from '../../src/utils/tokens';

// Supertest bound to the real Express app (no network port needed).
export const api = () => request(app);

// Mint an access token directly (bypasses login rate-limit + speed).
export const tokenFor = (user: { id: string; role: string }, profileId?: string) =>
  signAccess({ sub: user.id, role: user.role as never, profileId });

export const authHeader = (token: string) => ({ Authorization: `Bearer ${token}` });
