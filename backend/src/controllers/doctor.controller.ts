import type { RequestHandler } from 'express';
import { doctorService } from '../services/doctor.service';
import { ok } from '../utils/response';
import { Errors } from '../utils/errors';
import { requireProfileId } from '../utils/request';

export const doctorController = {
  getMe: (async (req, res, next) => {
    try {
      const profile = await doctorService.getMe(requireProfileId(req));
      ok(res, 'Doctor profile', profile);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  updateMe: (async (req, res, next) => {
    try {
      const profile = await doctorService.updateMe(requireProfileId(req), req.body);
      ok(res, 'Doctor profile updated', profile);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  addDocument: (async (req, res, next) => {
    try {
      if (!req.file) throw Errors.validation([{ path: ['file'], message: 'File is required' }]);
      const document = await doctorService.addDocument(requireProfileId(req), {
        type: req.body.type,
        buffer: req.file.buffer,
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
      });
      ok(res, 'Document uploaded', document, 201);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  submit: (async (req, res, next) => {
    try {
      const profile = await doctorService.submitForVerification(requireProfileId(req));
      ok(res, 'Profile submitted for verification', profile);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,
};
