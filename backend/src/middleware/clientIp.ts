import { isIP } from 'net';
import type { RequestHandler } from 'express';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      clientIp?: string;
    }
  }
}

// Netlify exposes the real client address as X-NF-Client-Connection-IP; it does
// not guarantee X-Forwarded-For. Cloudflare uses CF-Connecting-IP, and the
// self-hosted Nginx edge sets X-Real-IP. Fall back to Express's req.ip.
// Trust these headers only when the origin is reachable exclusively through the
// matching proxy/CDN; a direct request to the origin can spoof them.
const firstValidIp = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const candidate = value.split(',')[0]?.trim();
  return candidate && isIP(candidate) ? candidate : undefined;
};

export const clientIp: RequestHandler = (req, _res, next) => {
  req.clientIp =
    firstValidIp(req.headers['x-nf-client-connection-ip']) ??
    firstValidIp(req.headers['cf-connecting-ip']) ??
    firstValidIp(req.headers['x-real-ip']) ??
    req.ip;
  next();
};
