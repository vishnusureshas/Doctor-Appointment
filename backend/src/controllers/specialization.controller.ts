import type { RequestHandler } from 'express';
import type { UserRole } from '@prisma/client';
import { specializationService } from '../services/specialization.service';
import { audit } from '../utils/audit';
import { ok } from '../utils/response';
import { requireAuth } from '../utils/request';

export const specializationController = {
  list: (async (_req, res, next) => {
    try {
      const specializations = await specializationService.listPublic();
      ok(res, 'Specializations', specializations);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  getOne: (async (req, res, next) => {
    try {
      const specialization = await specializationService.getPublicById(req.params.id);
      ok(res, 'Specialization', specialization);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  listAdmin: (async (_req, res, next) => {
    try {
      const specializations = await specializationService.listAdmin();
      ok(res, 'Specializations', specializations);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  create: (async (req, res, next) => {
    try {
      const auth = requireAuth(req);
      const specialization = await specializationService.create(req.body);
      await audit({
        actorId: auth.userId,
        actorRole: auth.role as UserRole,
        action: 'SPECIALIZATION_CREATED',
        resource: `specialization_${specialization.id}`,
        resourceId: specialization.id,
        newValue: specialization as unknown as object,
      });
      ok(res, 'Specialization created', specialization, 201);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  update: (async (req, res, next) => {
    try {
      const auth = requireAuth(req);
      const specialization = await specializationService.update(req.params.id, req.body);
      await audit({
        actorId: auth.userId,
        actorRole: auth.role as UserRole,
        action: 'SPECIALIZATION_UPDATED',
        resource: `specialization_${specialization.id}`,
        resourceId: specialization.id,
        newValue: req.body,
      });
      ok(res, 'Specialization updated', specialization);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  remove: (async (req, res, next) => {
    try {
      const auth = requireAuth(req);
      await specializationService.softDelete(req.params.id);
      await audit({
        actorId: auth.userId,
        actorRole: auth.role as UserRole,
        action: 'SPECIALIZATION_DELETED',
        resource: `specialization_${req.params.id}`,
        resourceId: req.params.id,
      });
      ok(res, 'Specialization deleted');
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,
};
