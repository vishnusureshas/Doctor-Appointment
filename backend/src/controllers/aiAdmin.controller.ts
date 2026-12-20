import type { RequestHandler } from 'express';
import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { indexAllDoctors } from '../services/ai/indexing.service';
import { ok } from '../utils/response';

export const aiAdminController = {
  reindex: (async (req, res, next) => {
    try {
      const force = req.body?.force === true;
      const result = await indexAllDoctors({ force });
      await prisma.auditLog.create({
        data: {
          actorId: req.auth?.userId,
          action: 'AI_REINDEX',
          resource: 'ai_index',
          newValue: result as unknown as Prisma.InputJsonValue,
        },
      });
      ok(res, 'AI index', result);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,
};
