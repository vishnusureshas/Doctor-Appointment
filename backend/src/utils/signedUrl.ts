import crypto from 'crypto';
import path from 'path';
import { env } from '../config/env';

// Short-lived signed URLs for private files (guide §35.2).
// The signature covers `fileKey?exp=<epoch-ms>`; verification is HMAC-SHA256
// with a dedicated secret that is validated separately from the JWT keys.

const secret = () => env.FILE_SIGNING_SECRET;

export const SIGNED_URL_TTL_MS = 5 * 60 * 1000; // 5 minutes

export function signFileUrl(fileKey: string): string {
  const exp = Date.now() + SIGNED_URL_TTL_MS;
  const sig = hmac(`${fileKey}.${exp}`);
  return `/api/v1/files/${encodeURIComponent(fileKey)}?exp=${exp}&sig=${sig}`;
}

export function verifyFileSignature(fileKey: string, exp: string, sig: string): boolean {
  const expMs = Number(exp);
  if (!Number.isFinite(expMs) || Date.now() > expMs) return false;
  const expected = hmac(`${fileKey}.${exp}`);
  const a = Buffer.from(expected);
  const b = Buffer.from(sig);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function hmac(payload: string) {
  return crypto.createHmac('sha256', secret()).update(payload).digest('hex');
}

// File keys are posix paths like "doctors/<id>/uuid.pdf" — fully encode the
// key so it round-trips as a SINGLE route param segment (Express decodes it).
export const encodeKey = (fileKey: string) => encodeURIComponent(fileKey);

export const decodeKey = (raw: string) => {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
};

// Guard against path traversal when resolving stored keys.
export function isSafeFileKey(fileKey: string): boolean {
  if (!fileKey || fileKey.includes('..') || path.isAbsolute(fileKey)) return false;
  return /^[a-z0-9_-]+(\/[A-Za-z0-9._-]+)+$/i.test(fileKey);
}
