import type { RequestHandler } from 'express';
import { patientService } from '../services/patient.service';
import { ok } from '../utils/response';
import { requireProfileId } from '../utils/request';

export const patientController = {
  getMe: (async (req, res, next) => {
    try {
      const profile = await patientService.getMe(requireProfileId(req));
      ok(res, 'Patient profile', profile);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  updateMe: (async (req, res, next) => {
    try {
      const profile = await patientService.updateMe(requireProfileId(req), req.body);
      ok(res, 'Patient profile updated', profile);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,
};
