import type { RequestHandler } from 'express';
import { earningService } from '../services/earning.service';
import { dashboardService } from '../services/dashboard.service';
import { ok, paginate } from '../utils/response';
import { requireProfileId } from '../utils/request';

export const earningController = {
  earnings: (async (req, res, next) => {
    try {
      ok(res, 'Earnings', await earningService.getEarnings(requireProfileId(req)));
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  transactions: (async (req, res, next) => {
    try {
      const page = Number(req.query.page ?? 1) || 1;
      const limit = Math.min(Number(req.query.limit ?? 20) || 20, 100);
      const { data, total } = await earningService.listTransactions(
        requireProfileId(req),
        page,
        limit,
      );
      paginate(res, data, total, page, limit, 'Transactions');
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  dashboard: (async (req, res, next) => {
    try {
      ok(res, 'Dashboard', await dashboardService.getDoctorDashboard(requireProfileId(req)));
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  // §47.1: GET /api/v1/doctors/me/dashboard/charts?range=7d|30d
  charts: (async (req, res, next) => {
    try {
      const days = req.query.range === '30d' ? 30 : 7;
      ok(
        res,
        'Dashboard charts',
        await earningService.getDashboardCharts(requireProfileId(req), days),
      );
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,
};
