import type { RequestHandler } from 'express';
import { prisma } from '../config/prisma';
import { ok } from '../utils/response';
import { requireAuth } from '../utils/request';
import { Errors } from '../utils/errors';
import { getPermissionsForUser } from '../services/permission.service';

// GET/PATCH /api/v1/users/me (guide §49) — core identity fields only.

export const userController = {
  me: (async (req, res, next) => {
    try {
      const auth = requireAuth(req);
      const user = await prisma.user.findUnique({
        where: { id: auth.userId },
        select: {
          id: true,
          email: true,
          phone: true,
          role: true,
          status: true,
          emailVerified: true,
          lastLoginAt: true,
          createdAt: true,
        },
      });
      if (!user) throw Errors.invalidCredentials();
      const permissions = await getPermissionsForUser(user.id, user.role);
      ok(res, 'User', { ...user, permissions });
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  updateMe: (async (req, res, next) => {
    try {
      const auth = requireAuth(req);
      const user = await prisma.user.update({
        where: { id: auth.userId },
        data: { phone: req.body.phone },
        select: { id: true, email: true, phone: true, role: true, status: true },
      });
      ok(res, 'User updated', user);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,
};
