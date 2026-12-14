import type { RequestHandler } from 'express';
import { appointmentService } from '../services/appointment.service';
import { ok, paginate } from '../utils/response';
import { parsePagination } from '../utils/query';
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
      const { page, limit } = parsePagination(req.query);
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const { data, total } = await appointmentService.listForActor(auth, status, page, limit);
      paginate(res, data, total, page, limit, 'Appointments');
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
      const auth = requireAuth(req);
      const created =
        auth.role === 'DOCTOR'
          ? await appointmentService.doctorReschedule(
              requireProfileId(req),
              req.params.id,
              req.body.appointmentDate,
              req.body.startTime,
            )
          : // Only a PATIENT can reach here (route RBAC); keep the ownership check.
            await appointmentService.reschedule(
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
