import type { RequestHandler } from 'express';
import { prisma } from '../config/prisma';
import { Errors } from '../utils/errors';

export const requirePermission =
  (...codes: string[]): RequestHandler =>
  async (req, _res, next) => {
    try {
      if (!req.auth) return next(Errors.forbidden());
      if (req.auth.role === 'SUPER_ADMIN') return next(); // super admin bypass

      const admin = await prisma.adminUser.findUnique({
        where: { userId: req.auth.userId },
        include: { role: { include: { permissions: { include: { permission: true } } } } },
      });
      if (!admin || !admin.isActive) return next(Errors.forbidden());

      const granted = admin.role.permissions.map((rp) => rp.permission.code);
      const allowed = codes.some((c) => granted.includes(c));
      if (!allowed) return next(Errors.forbidden());

      req.auth.permissions = granted;
      next();
    } catch (e) {
      next(e);
    }
  };
