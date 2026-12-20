import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { uploadRateLimiter } from '../middleware/rateLimit';
import { upload } from '../middleware/upload';
import {
  prescriptionController,
  medicalRecordController,
  reviewController,
  complaintController,
} from '../controllers/healthcare.controller';
import {
  createPrescriptionSchema,
  updatePrescriptionSchema,
  createMedicalRecordSchema,
  createReviewSchema,
  updateReviewSchema,
  reportReviewSchema,
  replyReviewSchema,
  createComplaintSchema,
} from '../validators/healthcare.schema';

// ---------- PRESCRIPTIONS (§25) ----------
export const prescriptionRoutes = Router();
prescriptionRoutes.use(authenticate);

prescriptionRoutes.post(
  '/',
  requireRole('DOCTOR'),
  validate(createPrescriptionSchema),
  prescriptionController.create,
);
prescriptionRoutes.get('/', requireRole('PATIENT', 'DOCTOR'), prescriptionController.list);
prescriptionRoutes.get('/:id', requireRole('PATIENT', 'DOCTOR'), prescriptionController.getOne);
prescriptionRoutes.patch(
  '/:id',
  requireRole('DOCTOR'),
  validate(updatePrescriptionSchema),
  prescriptionController.update,
);
prescriptionRoutes.post('/:id/publish', requireRole('DOCTOR'), prescriptionController.publish);

// ---------- MEDICAL RECORDS (§26) ----------
export const medicalRecordRoutes = Router();
medicalRecordRoutes.use(authenticate);

medicalRecordRoutes.get('/', requireRole('PATIENT', 'DOCTOR'), medicalRecordController.list);
medicalRecordRoutes.get('/:id', requireRole('PATIENT', 'DOCTOR'), medicalRecordController.getOne);
medicalRecordRoutes.post(
  '/',
  requireRole('PATIENT'),
  uploadRateLimiter,
  upload.single('file'),
  validate(createMedicalRecordSchema),
  medicalRecordController.create,
);

// ---------- REVIEWS (§27) ----------
export const reviewRoutes = Router();

// Public: doctor reviews are readable without auth (rate-limited at mount).
reviewRoutes.get('/doctors/:id', reviewController.listForDoctor);

reviewRoutes.use(authenticate);
reviewRoutes.post('/', requireRole('PATIENT'), validate(createReviewSchema), reviewController.create);
reviewRoutes.post(
  '/:id/report',
  requireRole('PATIENT'),
  validate(reportReviewSchema),
  reviewController.report,
);
reviewRoutes.post(
  '/:id/reply',
  requireRole('DOCTOR'),
  validate(replyReviewSchema),
  reviewController.reply,
);
reviewRoutes.patch(
  '/:id',
  requireRole('PATIENT'),
  validate(updateReviewSchema),
  reviewController.update,
);
reviewRoutes.delete('/:id', requireRole('PATIENT'), reviewController.remove);

// ---------- COMPLAINTS (§28) ----------
export const complaintRoutes = Router();
complaintRoutes.use(authenticate);

complaintRoutes.post(
  '/',
  requireRole('PATIENT'),
  validate(createComplaintSchema),
  complaintController.create,
);
complaintRoutes.get('/', requireRole('PATIENT'), complaintController.listOwn);
complaintRoutes.get('/:id', requireRole('PATIENT'), complaintController.getOwn);
