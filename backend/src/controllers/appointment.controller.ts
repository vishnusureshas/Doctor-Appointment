import type { RequestHandler } from 'express';
import { appointmentService } from '../services/appointment.service';
import { ok, paginate } from '../utils/response';
import { requireAuth, requireProfileId } from '../utils/request';

export const appointmentController = {
  create: (async (req, res, next) => {
    try {
      const auth = requireAuth(req);
      const result = await appointmentService.createBooking(
        requireProfileId(req),
        auth.userId,
        req.body,
      );
      ok(res, 'Slot held. Complete payment to confirm.', result, 201);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  listMine: (async (req, res, next) => {
    try {
      const auth = requireAuth(req);
      const page = Number(req.query.page ?? 1) || 1;
      const limit = Math.min(Number(req.query.limit ?? 20) || 20, 100);
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const data = await appointmentService.listForActor(auth, status);
      // Lightweight in-process paging (list is scoped to the actor).
      const total = data.length;
      const paged = data.slice((page - 1) * limit, page * limit);
      paginate(res, paged, total, page, limit, 'Appointments');
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  getOne: (async (req, res, next) => {
    try {
      ok(res, 'Appointment', req.appointment);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  cancel: (async (req, res, next) => {
    try {
      const updated = await appointmentService.cancel(
        requireAuth(req),
        req.params.id,
        req.body.reason ?? '',
      );
      ok(res, 'Appointment cancelled', updated);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  reschedule: (async (req, res, next) => {
    try {
      const created = await appointmentService.reschedule(
        requireProfileId(req),
        req.params.id,
        req.body.appointmentDate,
        req.body.startTime,
      );
      ok(res, 'Appointment rescheduled', created, 201);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  complete: (async (req, res, next) => {
    try {
      const updated = await appointmentService.complete(
        requireProfileId(req),
        req.params.id,
        req.body.notes,
      );
      ok(res, 'Appointment completed', updated);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  noShow: (async (req, res, next) => {
    try {
      const updated = await appointmentService.markNoShow(requireProfileId(req), req.params.id);
      ok(res, 'Marked as no-show', updated);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  createSession: (async (req, res, next) => {
    try {
      const { meeting } = await appointmentService.createSession(
        requireProfileId(req),
        req.params.id,
      );
      ok(res, 'Session created', meeting);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  join: (async (req, res, next) => {
    try {
      const auth = requireAuth(req);
      const appt = req.appointment as Parameters<typeof appointmentService.joinWindow>[0];
      const isDoctor = auth.role === 'DOCTOR';
      ok(
        res,
        'Join info',
        await appointmentService.joinWindow(appt, {
          name: isDoctor ? 'Doctor' : 'Patient',
          moderator: isDoctor,
        }),
      );
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,
};
