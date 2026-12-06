import type { RequestHandler } from 'express';
import { prescriptionService } from '../services/prescription.service';
import { medicalRecordService } from '../services/medicalRecord.service';
import { reviewService } from '../services/review.service';
import { complaintService } from '../services/complaint.service';
import { ok, paginate } from '../utils/response';
import { requireAuth, requireProfileId } from '../utils/request';

const paging = (req: { query: Record<string, unknown> }) => {
  const page = Number(req.query.page ?? 1) || 1;
  const limit = Math.min(Number(req.query.limit ?? 20) || 20, 100);
  return { page, limit };
};

export const prescriptionController = {
  create: (async (req, res, next) => {
    try {
      ok(res, 'Prescription created', await prescriptionService.create(requireProfileId(req), req.body), 201);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  list: (async (req, res, next) => {
    try {
      const { page, limit } = paging(req);
      const { data, total } = await prescriptionService.listForActor(requireAuth(req), page, limit);
      paginate(res, data, total, page, limit, 'Prescriptions');
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  getOne: (async (req, res, next) => {
    try {
      ok(res, 'Prescription', await prescriptionService.getForActor(req.params.id, requireAuth(req)));
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  update: (async (req, res, next) => {
    try {
      ok(res, 'Prescription updated', await prescriptionService.update(requireProfileId(req), req.params.id, req.body));
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  publish: (async (req, res, next) => {
    try {
      ok(res, 'Prescription published', await prescriptionService.publish(requireProfileId(req), req.params.id));
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,
};

export const medicalRecordController = {
  list: (async (req, res, next) => {
    try {
      const { page, limit } = paging(req);
      const type = typeof req.query.type === 'string' ? req.query.type : undefined;
      const { data, total } = await medicalRecordService.listForActor(requireAuth(req), type, page, limit);
      paginate(res, data, total, page, limit, 'Medical records');
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  create: (async (req, res, next) => {
    try {
      const record = await medicalRecordService.createByPatient(requireProfileId(req), {
        type: req.body.type,
        title: req.body.title,
        notes: req.body.notes,
        appointmentId: req.body.appointmentId,
        file: req.file
          ? {
              buffer: req.file.buffer,
              originalName: req.file.originalname,
              mimeType: req.file.mimetype,
            }
          : undefined,
      });
      ok(res, 'Medical record created', record, 201);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  getOne: (async (req, res, next) => {
    try {
      const record = await medicalRecordService.getForActor(requireAuth(req), req.params.id);
      ok(res, 'Medical record', record);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,
};

export const reviewController = {
  update: (async (req, res, next) => {
    try {
      ok(
        res,
        'Review updated',
        await reviewService.updateOwn(requireProfileId(req), req.params.id, req.body),
      );
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  remove: (async (req, res, next) => {
    try {
      await reviewService.deleteOwn(requireProfileId(req), req.params.id);
      ok(res, 'Review deleted');
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  create: (async (req, res, next) => {
    try {
      ok(res, 'Review created', await reviewService.create(requireProfileId(req), req.body), 201);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  listForDoctor: (async (req, res, next) => {
    try {
      const { page, limit } = paging(req);
      const { data, total } = await reviewService.listForDoctor(req.params.id, page, limit);
      paginate(res, data, total, page, limit, 'Reviews');
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  report: (async (req, res, next) => {
    try {
      ok(res, 'Review reported', await reviewService.report(requireProfileId(req), req.params.id, req.body.reason));
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  reply: (async (req, res, next) => {
    try {
      ok(res, 'Reply saved', await reviewService.reply(requireProfileId(req), req.params.id, req.body.reply));
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,
};

export const complaintController = {
  create: (async (req, res, next) => {
    try {
      ok(res, 'Complaint created', await complaintService.create(requireAuth(req).userId, req.body), 201);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  listOwn: (async (req, res, next) => {
    try {
      const { page, limit } = paging(req);
      const { data, total } = await complaintService.listOwn(requireAuth(req).userId, page, limit);
      paginate(res, data, total, page, limit, 'Complaints');
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  getOwn: (async (req, res, next) => {
    try {
      ok(res, 'Complaint', await complaintService.getOwn(requireAuth(req).userId, req.params.id));
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,
};
