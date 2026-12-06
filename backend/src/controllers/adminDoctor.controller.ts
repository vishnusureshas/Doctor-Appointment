import type { RequestHandler } from 'express';
import { doctorService } from '../services/doctor.service';
import { ok } from '../utils/response';
import { requireAuth } from '../utils/request';

export const adminDoctorController = {
  list: (async (req, res, next) => {
    try {
      const doctors = await doctorService.list(req.query.verificationStatus as string | undefined);
      ok(res, 'Doctors', doctors);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  listPending: (async (_req, res, next) => {
    try {
      const doctors = await doctorService.listPending();
      ok(res, 'Pending doctors', doctors);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  approve: (async (req, res, next) => {
    try {
      const doctor = await doctorService.approve(requireAuth(req).userId, req.params.id);
      ok(res, 'Doctor approved', doctor);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  reject: (async (req, res, next) => {
    try {
      const doctor = await doctorService.reject(requireAuth(req).userId, req.params.id, req.body.reason);
      ok(res, 'Doctor rejected', doctor);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  suspend: (async (req, res, next) => {
    try {
      const doctor = await doctorService.suspend(requireAuth(req).userId, req.params.id);
      ok(res, 'Doctor suspended', doctor);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,
};
