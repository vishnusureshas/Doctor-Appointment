import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth';
import { requireAppointmentAccess } from '../middleware/ownership';
import { validate } from '../middleware/validate';
import { appointmentController } from '../controllers/appointment.controller';
import {
  createAppointmentSchema,
  rescheduleAppointmentSchema,
  cancelAppointmentSchema,
  completeAppointmentSchema,
} from '../validators/appointment.schema';

export const appointmentRoutes = Router();

appointmentRoutes.use(authenticate);

appointmentRoutes.post(
  '/',
  requireRole('PATIENT'),
  validate(createAppointmentSchema),
  appointmentController.create,
);
appointmentRoutes.get('/', requireRole('PATIENT', 'DOCTOR'), appointmentController.listMine);
appointmentRoutes.get(
  '/:id',
  requireRole('PATIENT', 'DOCTOR'),
  requireAppointmentAccess,
  appointmentController.getOne,
);
appointmentRoutes.post(
  '/:id/cancel',
  requireRole('PATIENT', 'DOCTOR'),
  requireAppointmentAccess,
  validate(cancelAppointmentSchema),
  appointmentController.cancel,
);
appointmentRoutes.post(
  '/:id/reschedule',
  requireRole('PATIENT', 'DOCTOR'),
  requireAppointmentAccess,
  validate(rescheduleAppointmentSchema),
  appointmentController.reschedule,
);
appointmentRoutes.post(
  '/:id/complete',
  requireRole('DOCTOR'),
  requireAppointmentAccess,
  validate(completeAppointmentSchema),
  appointmentController.complete,
);
appointmentRoutes.post(
  '/:id/no-show',
  requireRole('DOCTOR'),
  requireAppointmentAccess,
  appointmentController.noShow,
);
appointmentRoutes.post(
  '/:id/session',
  requireRole('DOCTOR'),
  requireAppointmentAccess,
  appointmentController.createSession,
);
appointmentRoutes.get(
  '/:id/join',
  requireRole('PATIENT', 'DOCTOR'),
  requireAppointmentAccess,
  appointmentController.join,
);
