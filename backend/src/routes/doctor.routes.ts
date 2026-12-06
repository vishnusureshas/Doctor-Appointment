import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { uploadRateLimiter } from '../middleware/rateLimit';
import { upload } from '../middleware/upload';
import { doctorController } from '../controllers/doctor.controller';
import { doctorScheduleController } from '../controllers/doctorSchedule.controller';
import { doctorClinicController } from '../controllers/clinic.controller';
import { earningController } from '../controllers/earning.controller';
import { updateDoctorSchema, doctorDocumentSchema } from '../validators/doctor.schema';
import {
  createAvailabilitySchema,
  updateAvailabilitySchema,
  createLeaveSchema,
  createBlockedSlotSchema,
} from '../validators/schedule.schema';
import {
  createClinicScheduleSchema,
  updateClinicScheduleSchema,
  addDoctorClinicSchema,
} from '../validators/clinic.schema';

export const doctorRoutes = Router();

// Public doctor endpoints (GET /, /:id, /:id/availability, /:id/reviews) are
// mounted separately in routes/index.ts — AFTER this router, so /me always
// resolves to the authenticated handlers below.

doctorRoutes.get('/me', authenticate, requireRole('DOCTOR'), doctorController.getMe);
doctorRoutes.patch(
  '/me',
  authenticate,
  requireRole('DOCTOR'),
  validate(updateDoctorSchema),
  doctorController.updateMe,
);
doctorRoutes.post(
  '/me/documents',
  authenticate,
  requireRole('DOCTOR'),
  uploadRateLimiter,
  upload.single('file'),
  validate(doctorDocumentSchema),
  doctorController.addDocument,
);
doctorRoutes.post('/me/submit', authenticate, requireRole('DOCTOR'), doctorController.submit);

// ---------- SCHEDULE (§18) ----------
doctorRoutes.use('/me', authenticate, requireRole('DOCTOR'));

doctorRoutes.get('/me/availability', doctorScheduleController.listAvailability);
doctorRoutes.post(
  '/me/availability',
  validate(createAvailabilitySchema),
  doctorScheduleController.createAvailability,
);
doctorRoutes.patch(
  '/me/availability/:id',
  validate(updateAvailabilitySchema),
  doctorScheduleController.updateAvailability,
);
doctorRoutes.delete('/me/availability/:id', doctorScheduleController.deleteAvailability);

doctorRoutes.get('/me/leaves', doctorScheduleController.listLeaves);
doctorRoutes.post('/me/leaves', validate(createLeaveSchema), doctorScheduleController.createLeave);
doctorRoutes.delete('/me/leaves/:id', doctorScheduleController.deleteLeave);

doctorRoutes.get('/me/blocked-slots', doctorScheduleController.listBlockedSlots);
doctorRoutes.post(
  '/me/blocked-slots',
  validate(createBlockedSlotSchema),
  doctorScheduleController.createBlockedSlot,
);
doctorRoutes.delete('/me/blocked-slots/:id', doctorScheduleController.deleteBlockedSlot);

// ---------- CLINICS (A53 — multiple locations) ----------
doctorRoutes.get('/me/clinics', doctorClinicController.list);
doctorRoutes.post(
  '/me/clinics',
  validate(addDoctorClinicSchema),
  doctorClinicController.assignSelf,
);
doctorRoutes.delete('/me/clinics/:clinicId', doctorClinicController.unassignSelf);

doctorRoutes.get('/me/clinic-schedules', doctorClinicController.listSchedules);
doctorRoutes.post(
  '/me/clinic-schedules',
  validate(createClinicScheduleSchema),
  doctorClinicController.createSchedule,
);
doctorRoutes.patch(
  '/me/clinic-schedules/:id',
  validate(updateClinicScheduleSchema),
  doctorClinicController.updateSchedule,
);
doctorRoutes.delete('/me/clinic-schedules/:id', doctorClinicController.deleteSchedule);

// ---------- EARNINGS (§30) ----------
doctorRoutes.get('/me/earnings', earningController.earnings);
doctorRoutes.get('/me/transactions', earningController.transactions);
doctorRoutes.get('/me/dashboard', earningController.dashboard);
doctorRoutes.get('/me/dashboard/charts', earningController.charts);
