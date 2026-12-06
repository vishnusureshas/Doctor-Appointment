import type { Request, RequestHandler } from 'express';
import { clinicService } from '../services/clinic.service';
import { ok } from '../utils/response';
import { requireAuth, requireProfileId } from '../utils/request';

const actor = (req: Request) => {
  const auth = requireAuth(req);
  return { userId: auth.userId, role: auth.role };
};

// ---------- PUBLIC ----------
export const clinicController = {
  list: (async (_req, res, next) => {
    try {
      ok(res, 'Clinics', await clinicService.listPublic());
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  getOne: (async (req, res, next) => {
    try {
      ok(res, 'Clinic', await clinicService.getPublicById(req.params.id));
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,
};

// ---------- ADMIN ----------
export const adminClinicController = {
  list: (async (_req, res, next) => {
    try {
      ok(res, 'Clinics', await clinicService.listAdmin());
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  create: (async (req, res, next) => {
    try {
      ok(res, 'Clinic created', await clinicService.create(req.body, actor(req)), 201);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  update: (async (req, res, next) => {
    try {
      ok(res, 'Clinic updated', await clinicService.update(req.params.id, req.body, actor(req)));
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  remove: (async (req, res, next) => {
    try {
      ok(res, 'Clinic deactivated', await clinicService.deactivate(req.params.id, actor(req)));
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  assignDoctor: (async (req, res, next) => {
    try {
      const row = await clinicService.assignDoctor(req.params.id, req.body.doctorId, actor(req));
      ok(res, 'Doctor assigned to clinic', row, 201);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  unassignDoctor: (async (req, res, next) => {
    try {
      await clinicService.unassignDoctor(req.params.id, req.params.doctorId, actor(req));
      ok(res, 'Doctor removed from clinic');
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,
};

// ---------- DOCTOR ----------
export const doctorClinicController = {
  list: (async (req, res, next) => {
    try {
      ok(res, 'Clinics', await clinicService.listForDoctor(requireProfileId(req)));
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  assignSelf: (async (req, res, next) => {
    try {
      const row = await clinicService.assignSelf(requireProfileId(req), req.body.clinicId);
      ok(res, 'Clinic added', row, 201);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  unassignSelf: (async (req, res, next) => {
    try {
      await clinicService.unassignSelf(requireProfileId(req), req.params.clinicId);
      ok(res, 'Clinic removed');
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  listSchedules: (async (req, res, next) => {
    try {
      const clinicId = typeof req.query.clinicId === 'string' ? req.query.clinicId : undefined;
      ok(res, 'Clinic schedules', await clinicService.listSchedules(requireProfileId(req), clinicId));
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  createSchedule: (async (req, res, next) => {
    try {
      const row = await clinicService.createSchedule(requireProfileId(req), req.body);
      ok(res, 'Clinic schedule created', row, 201);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  updateSchedule: (async (req, res, next) => {
    try {
      const row = await clinicService.updateSchedule(requireProfileId(req), req.params.id, req.body);
      ok(res, 'Clinic schedule updated', row);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  deleteSchedule: (async (req, res, next) => {
    try {
      await clinicService.deleteSchedule(requireProfileId(req), req.params.id);
      ok(res, 'Clinic schedule deleted');
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,
};
