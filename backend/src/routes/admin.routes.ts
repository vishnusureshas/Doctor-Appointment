import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { requirePermission } from '../middleware/rbac';
import { adminRateLimiter } from '../middleware/rateLimit';
import { validate } from '../middleware/validate';
import { specializationController } from '../controllers/specialization.controller';
import { adminDoctorController } from '../controllers/adminDoctor.controller';
import { aiAdminController } from '../controllers/aiAdmin.controller';
import { adminClinicController } from '../controllers/clinic.controller';
import {
  adminDashboardController,
  adminUserController,
  adminSettingsController,
  adminCmsController,
  adminReviewController,
  adminComplaintController,
  adminPaymentController,
  adminRefundController,
  adminAppointmentController,
  adminAuditController,
  adminPayoutController,
  adminCouponController,
  adminReportController,
  adminAdminUserController,
  adminMedicalRecordController,
  adminSchemas,
} from '../controllers/admin.controller';
import {
  createSpecializationSchema,
  updateSpecializationSchema,
} from '../validators/specialization.schema';
import {
  createClinicSchema,
  updateClinicSchema,
  assignClinicDoctorSchema,
} from '../validators/clinic.schema';
import { rejectDoctorSchema } from '../validators/doctor.schema';
import { updateComplaintSchema, moderateReviewSchema } from '../validators/healthcare.schema';
import { couponSchemas } from '../validators/coupon.schema';

export const adminRoutes = Router();

adminRoutes.use(authenticate);
adminRoutes.use(adminRateLimiter);

// ---------- DASHBOARD (§32.1) ----------
adminRoutes.get('/dashboard', requirePermission('dashboard.read'), adminDashboardController.get);

// ---------- USERS (§48) ----------
adminRoutes.get('/users', requirePermission('users.read'), adminUserController.list);
adminRoutes.get('/users/:id', requirePermission('users.read'), adminUserController.get);
adminRoutes.patch(
  '/users/:id',
  requirePermission('users.write'),
  validate(adminSchemas.adminUserUpdate),
  adminUserController.update,
);
adminRoutes.post(
  '/users/:id/activate',
  requirePermission('users.write'),
  adminUserController.setStatus('ACTIVE'),
);
adminRoutes.post(
  '/users/:id/deactivate',
  requirePermission('users.write'),
  adminUserController.setStatus('INACTIVE'),
);
adminRoutes.post(
  '/users/:id/suspend',
  requirePermission('users.suspend'),
  validate(adminSchemas.adminUserAction),
  adminUserController.setStatus('SUSPENDED'),
);
adminRoutes.post('/users/:id/restore', requirePermission('users.write'), adminUserController.restore);
adminRoutes.delete('/users/:id', requirePermission('users.suspend'), adminUserController.remove);

// ---------- ADMIN STAFF (§49 /admin/admin-users; Appendix A: SUPER_ADMIN) ----------
adminRoutes.get('/admin-roles', requirePermission('admins.read'), adminAdminUserController.roles);
adminRoutes.get('/admin-users', requirePermission('admins.read'), adminAdminUserController.list);
adminRoutes.post(
  '/admin-users',
  requirePermission('admins.write'),
  validate(adminSchemas.createAdmin),
  adminAdminUserController.create,
);
adminRoutes.patch(
  '/admin-users/:id',
  requirePermission('admins.write'),
  validate(adminSchemas.updateAdmin),
  adminAdminUserController.update,
);

// ---------- SPECIALIZATIONS (§16) ----------
adminRoutes.get(
  '/specializations',
  requirePermission('specializations.read'),
  specializationController.listAdmin,
);
adminRoutes.post(
  '/specializations',
  requirePermission('specializations.write'),
  validate(createSpecializationSchema),
  specializationController.create,
);
adminRoutes.patch(
  '/specializations/:id',
  requirePermission('specializations.write'),
  validate(updateSpecializationSchema),
  specializationController.update,
);
adminRoutes.delete(
  '/specializations/:id',
  requirePermission('specializations.write'),
  specializationController.remove,
);

// ---------- CLINICS (A53 — multiple locations, Phase 2) ----------
adminRoutes.get('/clinics', requirePermission('clinics.read'), adminClinicController.list);
adminRoutes.post(
  '/clinics',
  requirePermission('clinics.write'),
  validate(createClinicSchema),
  adminClinicController.create,
);
adminRoutes.patch(
  '/clinics/:id',
  requirePermission('clinics.write'),
  validate(updateClinicSchema),
  adminClinicController.update,
);
adminRoutes.delete(
  '/clinics/:id',
  requirePermission('clinics.write'),
  adminClinicController.remove,
);
adminRoutes.post(
  '/clinics/:id/doctors',
  requirePermission('clinics.write'),
  validate(assignClinicDoctorSchema),
  adminClinicController.assignDoctor,
);
adminRoutes.delete(
  '/clinics/:id/doctors/:doctorId',
  requirePermission('clinics.write'),
  adminClinicController.unassignDoctor,
);

// ---------- DOCTORS (§17.2) ----------
adminRoutes.get('/doctors', requirePermission('doctors.read'), adminDoctorController.list);
adminRoutes.get('/doctors/pending', requirePermission('doctors.read'), adminDoctorController.listPending);
adminRoutes.post(
  '/doctors/:id/approve',
  requirePermission('doctors.verify'),
  adminDoctorController.approve,
);
adminRoutes.post(
  '/doctors/:id/reject',
  requirePermission('doctors.reject'),
  validate(rejectDoctorSchema),
  adminDoctorController.reject,
);
adminRoutes.post(
  '/doctors/:id/suspend',
  requirePermission('doctors.suspend'),
  adminDoctorController.suspend,
);

// ---------- AI INDEX (public doctor profiles only) ----------
adminRoutes.post('/ai/reindex', requirePermission('settings.write'), aiAdminController.reindex);

// ---------- APPOINTMENTS (§32.2) ----------
adminRoutes.get('/appointments', requirePermission('appointments.read'), adminAppointmentController.list);
adminRoutes.post(
  '/appointments/:id/cancel',
  requirePermission('appointments.manage', 'appointments.cancel'),
  validate(adminSchemas.cancelAppointment),
  adminAppointmentController.cancel,
);
adminRoutes.post(
  '/appointments/:id/reschedule',
  requirePermission('appointments.manage', 'appointments.reschedule'),
  validate(adminSchemas.rescheduleAppointment),
  adminAppointmentController.reschedule,
);

// ---------- PAYMENTS & REFUNDS (§21/§22) ----------
adminRoutes.get('/payments', requirePermission('payments.read'), adminPaymentController.list);
adminRoutes.post(
  '/payments/:id/refund',
  requirePermission('payments.refund'),
  validate(adminSchemas.refundPayment),
  adminPaymentController.refund,
);
adminRoutes.get('/refunds', requirePermission('payments.read'), adminRefundController.list);
adminRoutes.post(
  '/refunds/:id/retry',
  requirePermission('payments.refund'),
  adminRefundController.retry,
);

// ---------- PAYOUTS (§30) ----------
adminRoutes.get('/payouts', requirePermission('payouts.read'), adminPayoutController.list);
adminRoutes.post('/payouts/:doctorId/run', requirePermission('payouts.write'), adminPayoutController.run);
adminRoutes.post(
  '/payouts/:doctorId/retry',
  requirePermission('payouts.write'),
  adminPayoutController.retry,
);
adminRoutes.post(
  '/payouts/:doctorId/sync',
  requirePermission('payouts.write'),
  adminPayoutController.sync,
);

// ---------- REVIEWS (§27.2) ----------
adminRoutes.get('/reviews', requirePermission('reviews.read'), adminReviewController.list);
adminRoutes.post(
  '/reviews/:id/moderate',
  requirePermission('reviews.moderate'),
  validate(moderateReviewSchema),
  adminReviewController.moderate,
);

// ---------- COMPLAINTS (§28) ----------
adminRoutes.get('/complaints', requirePermission('complaints.read'), adminComplaintController.list);
adminRoutes.patch(
  '/complaints/:id',
  requirePermission('complaints.manage'),
  validate(updateComplaintSchema),
  adminComplaintController.update,
);

// ---------- COUPONS (§29/§49) ----------
adminRoutes.get('/coupons', requirePermission('coupons.read'), adminCouponController.list);
adminRoutes.post(
  '/coupons',
  requirePermission('coupons.write'),
  validate(couponSchemas.create),
  adminCouponController.create,
);
adminRoutes.patch(
  '/coupons/:id',
  requirePermission('coupons.write'),
  validate(couponSchemas.update),
  adminCouponController.update,
);
adminRoutes.delete('/coupons/:id', requirePermission('coupons.write'), adminCouponController.remove);

// ---------- REPORTS (§33) ----------
adminRoutes.get('/reports', requirePermission('reports.read'), adminReportController.summary);
adminRoutes.get('/reports/appointments', requirePermission('reports.read'), adminReportController.appointments);
adminRoutes.get('/reports/revenue', requirePermission('reports.read'), adminReportController.revenue);
adminRoutes.get('/reports/doctors', requirePermission('reports.read'), adminReportController.doctors);
adminRoutes.post('/reports/export', requirePermission('reports.export'), adminReportController.export);

// ---------- CMS & SETTINGS (§34) ----------
adminRoutes.get('/cms', requirePermission('cms.read'), adminCmsController.list);
adminRoutes.post(
  '/cms',
  requirePermission('cms.write'),
  validate(adminSchemas.cms),
  adminCmsController.create,
);
adminRoutes.patch(
  '/cms/:id',
  requirePermission('cms.write'),
  validate(adminSchemas.cmsUpdate),
  adminCmsController.update,
);
adminRoutes.post('/cms/:id/publish', requirePermission('cms.write'), adminCmsController.publish);

adminRoutes.get('/settings', requirePermission('settings.read'), adminSettingsController.list);
adminRoutes.patch(
  '/settings',
  requirePermission('settings.write'),
  validate(adminSchemas.updateSettings),
  adminSettingsController.update,
);

// ---------- AUDIT LOGS (§33) ----------
adminRoutes.get('/audit-logs', requirePermission('audit_logs.read'), adminAuditController.list);

// ---------- MEDICAL RECORDS (limited + audited — guide §26 / Appendix A) ----------
adminRoutes.get(
  '/medical-records',
  requirePermission('medical_records.read'),
  adminMedicalRecordController.list,
);
adminRoutes.get(
  '/medical-records/:id',
  requirePermission('medical_records.read'),
  adminMedicalRecordController.getOne,
);
