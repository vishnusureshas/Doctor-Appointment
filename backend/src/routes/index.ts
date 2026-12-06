import { Router } from 'express';
import { authRoutes } from './auth.routes';
import { userRoutes } from './user.routes';
import { patientRoutes } from './patient.routes';
import { publicDoctorRoutes } from './public.routes';
import { doctorRoutes } from './doctor.routes';
import { specializationRoutes } from './specialization.routes';
import { appointmentRoutes } from './appointment.routes';
import { paymentRoutes } from './payment.routes';
import {
  prescriptionRoutes,
  medicalRecordRoutes,
  reviewRoutes,
  complaintRoutes,
} from './healthcare.routes';
import { notificationRoutes } from './notification.routes';
import { couponRoutes } from './coupon.routes';
import { fileRoutes } from './file.routes';
import {
  cmsRoutes,
  statusRoutes,
  availabilityRoutes,
  publicSettingsRoutes,
  publicClinicRoutes,
} from './public.routes';
import { refundRoutes } from './refund.routes';
import { reportRoutes } from './report.routes';
import { adminRoutes } from './admin.routes';

export const apiRouter = Router();

apiRouter.use('/auth', authRoutes);
apiRouter.use('/users', userRoutes);
apiRouter.use('/patients', patientRoutes);
// The authenticated /me doctor router must be mounted BEFORE the public
// /:id router, otherwise GET /doctors/me is swallowed by the /:id match.
apiRouter.use('/doctors', doctorRoutes);
apiRouter.use('/doctors', publicDoctorRoutes);
apiRouter.use('/specializations', specializationRoutes);
apiRouter.use('/appointments', appointmentRoutes);
apiRouter.use('/payments', paymentRoutes);
apiRouter.use('/prescriptions', prescriptionRoutes);
apiRouter.use('/medical-records', medicalRecordRoutes);
apiRouter.use('/reviews', reviewRoutes);
apiRouter.use('/complaints', complaintRoutes);
apiRouter.use('/notifications', notificationRoutes);
apiRouter.use('/coupons', couponRoutes);
apiRouter.use('/refunds', refundRoutes); // §22/§49 — patient refunds (PATIENT)
apiRouter.use('/availability', availabilityRoutes); // §49 — /availability/doctors/:id alias
apiRouter.use('/settings', publicSettingsRoutes); // §34.2 — public safe settings
apiRouter.use('/clinics', publicClinicRoutes); // §53 — active clinics (multi-location)
apiRouter.use('/reports', reportRoutes); // §33/§49 — reports.read / reports.export
apiRouter.use('/files', fileRoutes);
apiRouter.use('/cms', cmsRoutes);
apiRouter.use('/status', statusRoutes);
apiRouter.use('/admin', adminRoutes);

apiRouter.get('/', (_req, res) => {
  res.json({
    success: true,
    message: 'Doctor Appointment API v1',
    data: { version: '1.0.0' },
  });
});
