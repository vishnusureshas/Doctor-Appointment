import type { RequestHandler } from 'express';
import { specializationService } from '../services/specialization.service';
import { ok } from '../utils/response';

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
      const specialization = await specializationService.create(req.body);
      ok(res, 'Specialization created', specialization, 201);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  update: (async (req, res, next) => {
    try {
      const specialization = await specializationService.update(req.params.id, req.body);
      ok(res, 'Specialization updated', specialization);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  remove: (async (req, res, next) => {
    try {
      await specializationService.softDelete(req.params.id);
      ok(res, 'Specialization deleted');
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,
};
