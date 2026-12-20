import type { RequestHandler } from 'express';
import { env } from '../config/env';
import { searchService } from '../services/search.service';
import { availabilityService } from '../services/availability.service';
import { cmsService } from '../services/cms.service';
import { getSetting } from '../services/settings.service';
import { semanticSearch, similarDoctors } from '../services/ai/semanticSearch.service';
import { ok, paginate } from '../utils/response';
import { parsePagination } from '../utils/query';
import { isValidDateOnly } from '../utils/date';

const str = (v: unknown) => (typeof v === 'string' && v.length ? v : undefined);
const num = (v: unknown) => (v !== undefined && v !== '' ? Number(v) : undefined);

export const publicDoctorController = {
  // GET /api/v1/doctors (§39.1)
  search: (async (req, res, next) => {
    try {
      const { page, limit } = parsePagination(req.query);
      const { data, total } = await searchService.searchDoctors({
        search: str(req.query.search),
        specialization: str(req.query.specialization),
        location: str(req.query.location),
        language: str(req.query.language),
        minExperience: num(req.query.minExperience),
        maxFee: num(req.query.maxFee),
        minRating: num(req.query.minRating),
        consultationType: str(req.query.consultationType),
        clinicId: str(req.query.clinicId),
        date: str(req.query.date),
        availableOnly: req.query.availableOnly === 'true',
        sort: str(req.query.sort),
        page,
        limit,
      });
      paginate(res, data, total, page, limit, 'Doctors');
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  // GET /api/v1/doctors/search/semantic — AI-ranked public doctor search.
  semanticSearch: (async (req, res, next) => {
    try {
      const q = str(req.query.q)?.trim();
      if (!q || q.length < 3) {
        return res.status(422).json({
          success: false,
          message: 'A search query of at least 3 characters is required',
          code: 'VALIDATION_ERROR',
          errors: [{ path: ['q'], message: 'A search query of at least 3 characters is required' }],
        });
      }
      if (q.length > env.AI_MAX_QUERY_CHARS) {
        return res.status(422).json({
          success: false,
          message: `A search query may not exceed ${env.AI_MAX_QUERY_CHARS} characters`,
          code: 'VALIDATION_ERROR',
          errors: [
            {
              path: ['q'],
              message: `A search query may not exceed ${env.AI_MAX_QUERY_CHARS} characters`,
            },
          ],
        });
      }

      const { page, limit } = parsePagination(req.query);
      const result = await semanticSearch({
        q,
        specialization: str(req.query.specialization),
        location: str(req.query.location),
        language: str(req.query.language),
        minExperience: num(req.query.minExperience),
        maxFee: num(req.query.maxFee),
        minRating: num(req.query.minRating),
        consultationType: str(req.query.consultationType),
        clinicId: str(req.query.clinicId),
        date: str(req.query.date),
        availableOnly: req.query.availableOnly === 'true',
        sort: str(req.query.sort),
        page,
        limit,
      });

      return res.json({
        success: true,
        message: 'Doctors',
        data: result.data,
        pagination: {
          page,
          limit,
          total: result.total,
          totalPages: Math.ceil(result.total / limit),
        },
        meta: result.meta,
      });
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  // GET /api/v1/doctors/:id/similar — embedding-based related doctors.
  similar: (async (req, res, next) => {
    try {
      const profile = await searchService.getDoctorProfile(req.params.id);
      if (!profile) {
        return res
          .status(404)
          .json({ success: false, message: 'Doctor not found', code: 'NOT_FOUND', errors: [] });
      }

      const requested = Number(req.query.limit);
      const limit = Number.isFinite(requested) ? Math.min(Math.max(Math.trunc(requested), 1), 10) : 4;
      const result = await similarDoctors(req.params.id, limit);
      return res.json({
        success: true,
        message: 'Similar doctors',
        data: result.data,
        meta: result.meta,
      });
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  // GET /api/v1/doctors/:id (§49)
  getOne: (async (req, res, next) => {
    try {
      const profile = await searchService.getDoctorProfile(req.params.id);
      if (!profile) {
        return res
          .status(404)
          .json({ success: false, message: 'Doctor not found', code: 'NOT_FOUND', errors: [] });
      }
      ok(res, 'Doctor', profile);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  // GET /api/v1/doctors/:id/availability?date=&consultationType= (§19.3)
  availability: (async (req, res, next) => {
    try {
      const date = str(req.query.date);
      if (!date || !isValidDateOnly(date)) {
        return res.status(422).json({
          success: false,
          message: 'A valid date (YYYY-MM-DD) is required',
          code: 'VALIDATION_ERROR',
          errors: [{ path: ['date'], message: 'A valid date is required' }],
        });
      }
      const consultationType = str(req.query.consultationType) ?? 'IN_PERSON';
      const clinicId = str(req.query.clinicId);
      const slots = await availabilityService.getBookableSlots(
        req.params.id,
        date,
        consultationType,
        clinicId,
      );
      ok(res, 'Availability', { date, consultationType, clinicId: clinicId ?? null, slots });
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,
};

export const cmsPublicController = {
  get: (async (req, res, next) => {
    try {
      const content = await cmsService.getPublished(req.params.slug);
      if (!content) {
        return res
          .status(404)
          .json({ success: false, message: 'Page not found', code: 'NOT_FOUND', errors: [] });
      }
      ok(res, 'CMS content', content);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,
};

export const publicSettingsController = {
  // GET /api/v1/settings (§34.2) — public, safe subset only: booking policies
  // the frontend needs plus platform defaults. Never expose privileged keys.
  get: (async (_req, res, next) => {
    try {
      const [cancellationWindow, refundPolicy, leavePolicy] = await Promise.all([
        getSetting<number>('cancellation_window_hours', 12),
        getSetting<{ hours24: number; hours12: number }>('refund_policy', { hours24: 100, hours12: 50 }),
        getSetting<unknown>('leave_policy', null),
      ]);
      ok(res, 'Settings', {
        cancellation_window_hours: cancellationWindow,
        refund_policy: refundPolicy,
        leave_policy: leavePolicy,
        timezone: env.DEFAULT_TIMEZONE,
        currency: env.DEFAULT_CURRENCY,
        slot_duration_minutes: env.DEFAULT_SLOT_DURATION,
        payment_mode: env.PAYMENT_MODE,
      });
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,
};

export const statusController = {
  // GET /api/v1/status (§45.3) — public maintenance flag.
  get: (async (_req, res, next) => {
    try {
      const maintenance = await getSetting<boolean>('maintenance_mode', false);
      res.json({ success: true, data: { maintenance } });
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,
};
