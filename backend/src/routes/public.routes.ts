import { Router } from 'express';
import { searchRateLimiter } from '../middleware/rateLimit';
import {
  publicDoctorController,
  cmsPublicController,
  statusController,
  publicSettingsController,
} from '../controllers/public.controller';
import { clinicController } from '../controllers/clinic.controller';
import { reviewController } from '../controllers/healthcare.controller';

// Public, unauthenticated endpoints (guide §39, §49). Rate-limited (§39.3).

export const publicDoctorRoutes = Router();

publicDoctorRoutes.get('/', searchRateLimiter, publicDoctorController.search);
publicDoctorRoutes.get('/:id/availability', searchRateLimiter, publicDoctorController.availability);
publicDoctorRoutes.get('/:id/reviews', searchRateLimiter, reviewController.listForDoctor);
publicDoctorRoutes.get('/:id', publicDoctorController.getOne);

export const cmsRoutes = Router();
cmsRoutes.get('/:slug', cmsPublicController.get);

export const statusRoutes = Router();
statusRoutes.get('/', statusController.get);

// §49: /api/v1/availability/doctors/:id — alias of the doctor availability
// lookup so clients can use a stable /availability prefix.
export const availabilityRoutes = Router();
availabilityRoutes.get('/doctors/:id', searchRateLimiter, publicDoctorController.availability);

// §34.2: public read of the safe settings subset (booking policies +
// platform defaults). Internal/privileged settings stay under /admin.
export const publicSettingsRoutes = Router();
publicSettingsRoutes.get('/', publicSettingsController.get);

// §53 — public list/detail of active clinics (multi-location doctors).
export const publicClinicRoutes = Router();
publicClinicRoutes.get('/', searchRateLimiter, clinicController.list);
publicClinicRoutes.get('/:id', clinicController.getOne);
