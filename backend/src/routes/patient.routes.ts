import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { patientController } from '../controllers/patient.controller';
import { patientDashboardController } from '../controllers/patientDashboard.controller';
import { updatePatientSchema } from '../validators/patient.schema';

export const patientRoutes = Router();

patientRoutes.use(authenticate, requireRole('PATIENT'));

patientRoutes.get('/me', patientController.getMe);
patientRoutes.patch('/me', validate(updatePatientSchema), patientController.updateMe);
patientRoutes.get('/me/dashboard', patientDashboardController.get);
