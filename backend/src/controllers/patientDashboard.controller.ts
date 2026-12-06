import type { RequestHandler } from 'express';
import { dashboardService } from '../services/dashboard.service';
import { ok } from '../utils/response';
import { requireAuth, requireProfileId } from '../utils/request';

export const patientDashboardController = {
  get: (async (req, res, next) => {
    try {
      const auth = requireAuth(req);
      ok(res, 'Dashboard', await dashboardService.getPatientDashboard(requireProfileId(req), auth.userId));
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,
};
