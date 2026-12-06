import type { RequestHandler } from 'express';
import { verifyAccess } from '../utils/tokens';
import { prisma } from '../config/prisma';
import { Errors } from '../utils/errors';
import type { UserRole } from '@prisma/client';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: { userId: string; role: UserRole; profileId?: string; permissions?: string[] };
    }
  }
}

export const authenticate: RequestHandler = async (req, _res, next) => {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw Errors.invalidCredentials();
    const payload = verifyAccess(header.slice(7));

    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) throw Errors.invalidCredentials();
    if (user.status === 'SUSPENDED') throw Errors.accountSuspended();
    if (user.status === 'DELETED' || user.status === 'INACTIVE') throw Errors.invalidCredentials();

    req.auth = { userId: user.id, role: user.role, profileId: payload.profileId };
    next();
  } catch (e) {
    next(e instanceof Error && 'statusCode' in e ? e : Errors.invalidCredentials());
  }
};

export const requireRole =
  (...roles: UserRole[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.auth || !roles.includes(req.auth.role)) return next(Errors.forbidden());
    next();
  };
