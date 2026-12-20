import type { RequestHandler } from 'express';
import { randomUUID } from 'crypto';
import { prisma } from '../config/prisma';
import { logger } from '../config/logger';
import { dashboardService } from '../services/dashboard.service';
import { adminUserService } from '../services/adminUser.service';
import { complaintService } from '../services/complaint.service';
import { reviewService } from '../services/review.service';
import { couponAdminService } from '../services/couponAdmin.service';
import { couponService } from '../services/coupon.service';
import { earningService } from '../services/earning.service';
import { refundService } from '../services/refund.service';
import { appointmentService } from '../services/appointment.service';
import { medicalRecordService } from '../services/medicalRecord.service';
import { reportService } from '../services/report.service';
import { cmsService } from '../services/cms.service';
import { setSetting } from '../services/settings.service';
import { audit } from '../utils/audit';
import { ok, paginate } from '../utils/response';
import { parsePagination } from '../utils/query';
import { requireAuth } from '../utils/request';
import { Errors } from '../utils/errors';
import { isValidDateOnly } from '../utils/date';
import { z } from 'zod';

const paging = (req: { query: Record<string, unknown> }) => parsePagination(req.query);

const str = (v: unknown) => (typeof v === 'string' ? v : undefined);

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const APPOINTMENT_STATUSES = [
  'PENDING_PAYMENT',
  'CONFIRMED',
  'CANCELLED_BY_PATIENT',
  'CANCELLED_BY_DOCTOR',
  'CANCELLED_BY_ADMIN',
  'RESCHEDULED',
  'COMPLETED',
  'NO_SHOW',
  'EXPIRED',
] as const;

function validateDateRange(from?: string, to?: string) {
  if (from !== undefined && !isValidDateOnly(from)) {
    throw Errors.validation([{ path: ['from'], message: 'from must be a valid YYYY-MM-DD date' }]);
  }
  if (to !== undefined && !isValidDateOnly(to)) {
    throw Errors.validation([{ path: ['to'], message: 'to must be a valid YYYY-MM-DD date' }]);
  }
  if (from && to && from > to) {
    throw Errors.validation([{ path: ['to'], message: 'to must be on or after from' }]);
  }
}

function validateUuidFilter(path: string, value?: string) {
  if (value && !UUID_PATTERN.test(value)) {
    throw Errors.validation([{ path: [path], message: `${path} must be a valid UUID` }]);
  }
}

const PAYMENT_STATUSES = [
  'CREATED',
  'PENDING',
  'SUCCESS',
  'FAILED',
  'REFUND_PENDING',
  'REFUNDED',
  'PARTIALLY_REFUNDED',
] as const;

// §33.1: ranges above this row count are exported as background jobs instead
// of blocking the request.
const EXPORT_SYNC_ROW_LIMIT = 1000;

export const adminDashboardController = {
  get: (async (req, res, next) => {
    try {
      ok(
        res,
        'Dashboard',
        await dashboardService.getAdminDashboard(
          str(req.query.range) ?? 'today',
          str(req.query.from),
          str(req.query.to),
        ),
      );
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,
};

export const adminUserController = {
  list: (async (req, res, next) => {
    try {
      const { page, limit } = paging(req);
      const { data, total } = await adminUserService.list(
        { role: str(req.query.role), status: str(req.query.status), search: str(req.query.search) },
        page,
        limit,
      );
      paginate(res, data, total, page, limit, 'Users');
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  get: (async (req, res, next) => {
    try {
      ok(res, 'User', await adminUserService.get(req.params.id));
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  update: (async (req, res, next) => {
    try {
      const auth = requireAuth(req);
      ok(res, 'User updated', await adminUserService.update(auth.userId, req.params.id, req.body));
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  setStatus: (status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED'): RequestHandler =>
    async (req, res, next) => {
      try {
        const auth = requireAuth(req);
        ok(
          res,
          `User ${status.toLowerCase()}`,
          await adminUserService.setStatus(auth.userId, req.params.id, status, req.body?.reason),
        );
      } catch (e) {
        next(e);
      }
    },

  restore: (async (req, res, next) => {
    try {
      ok(res, 'User restored', await adminUserService.restore(requireAuth(req).userId, req.params.id));
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  remove: (async (req, res, next) => {
    try {
      ok(res, 'User deleted', await adminUserService.softDelete(requireAuth(req).userId, req.params.id));
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,
};

export const adminAdminUserController = {
  // Admin-staff management (A15.49 /admin/admin-users; Appendix A: admins.* only).
  roles: (async (_req, res, next) => {
    try {
      ok(res, 'Admin roles', await adminUserService.listRoles());
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  list: (async (req, res, next) => {
    try {
      const { page, limit } = paging(req);
      const { data, total } = await adminUserService.listAdmins(page, limit);
      paginate(res, data, total, page, limit, 'Admin users');
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  create: (async (req, res, next) => {
    try {
      ok(res, 'Admin user created', await adminUserService.createAdmin(requireAuth(req), req.body), 201);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  update: (async (req, res, next) => {
    try {
      ok(
        res,
        'Admin user updated',
        await adminUserService.updateAdmin(requireAuth(req), req.params.id, req.body),
      );
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,
};

export const adminSettingsController = {
  list: (async (_req, res, next) => {
    try {
      const settings = await prisma.systemSetting.findMany({ orderBy: { key: 'asc' } });
      ok(res, 'Settings', settings);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  update: (async (req, res, next) => {
    try {
      const auth = requireAuth(req);
      const { key, value } = req.body as { key: string; value: unknown };
      if (!key) throw Errors.validation([{ path: ['key'], message: 'key is required' }]);
      await setSetting(key, value, auth.userId);
      ok(res, 'Setting updated', { key, value });
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,
};

export const adminCmsController = {
  list: (async (_req, res, next) => {
    try {
      ok(res, 'CMS content', await cmsService.list());
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  create: (async (req, res, next) => {
    try {
      const auth = requireAuth(req);
      const row = await cmsService.create(req.body);
      await audit({
        actorId: auth.userId,
        action: 'CMS_CREATED',
        resource: `cms_${row.slug}`,
        resourceId: row.id,
      });
      ok(res, 'CMS content created', row, 201);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  update: (async (req, res, next) => {
    try {
      const auth = requireAuth(req);
      const row = await cmsService.update(req.params.id, req.body);
      await audit({
        actorId: auth.userId,
        action: 'CMS_UPDATED',
        resource: `cms_${row.slug}`,
        resourceId: row.id,
      });
      ok(res, 'CMS content updated', row);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  publish: (async (req, res, next) => {
    try {
      const auth = requireAuth(req);
      const row = await cmsService.publish(req.params.id, auth.userId);
      await audit({
        actorId: auth.userId,
        action: 'CMS_PUBLISHED',
        resource: `cms_${row.slug}`,
        resourceId: row.id,
      });
      ok(res, 'CMS content published', row);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,
};

export const adminReviewController = {
  list: (async (req, res, next) => {
    try {
      const { page, limit } = paging(req);
      const { data, total } = await reviewService.listAdmin(
        { status: str(req.query.status) },
        page,
        limit,
      );
      paginate(res, data, total, page, limit, 'Reviews');
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  moderate: (async (req, res, next) => {
    try {
      const auth = requireAuth(req);
      const row = await reviewService.moderate(req.params.id, req.body.status);
      await audit({
        actorId: auth.userId,
        action: 'REVIEW_MODERATED',
        resource: `review_${req.params.id}`,
        resourceId: req.params.id,
        newValue: { status: req.body.status },
      });
      ok(res, 'Review moderated', row);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,
};

export const adminComplaintController = {
  list: (async (req, res, next) => {
    try {
      const { page, limit } = paging(req);
      const { data, total } = await complaintService.listAdmin(
        { status: str(req.query.status), priority: str(req.query.priority) },
        page,
        limit,
      );
      paginate(res, data, total, page, limit, 'Complaints');
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  update: (async (req, res, next) => {
    try {
      const auth = requireAuth(req);
      const row = await complaintService.update(req.params.id, req.body);
      await audit({
        actorId: auth.userId,
        action: 'COMPLAINT_UPDATED',
        resource: `complaint_${req.params.id}`,
        resourceId: req.params.id,
        newValue: req.body,
      });
      ok(res, 'Complaint updated', row);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,
};

export const adminPaymentController = {
  list: (async (req, res, next) => {
    try {
      const { page, limit } = paging(req);
      const status = str(req.query.status)?.toUpperCase();
      if (status && !PAYMENT_STATUSES.includes(status as (typeof PAYMENT_STATUSES)[number])) {
        throw Errors.validation([
          { path: ['status'], message: `status must be one of: ${PAYMENT_STATUSES.join(', ')}` },
        ]);
      }
      const where = status ? { status: status as never } : {};
      const [data, total] = await Promise.all([
        prisma.payment.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
          select: {
            id: true,
            appointmentId: true,
            patientId: true,
            doctorId: true,
            gateway: true,
            orderId: true,
            gatewayOrderId: true,
            transactionId: true,
            amount: true,
            currency: true,
            status: true,
            paidAt: true,
            createdAt: true,
            updatedAt: true,
            patient: { select: { id: true, fullName: true } },
            doctor: { select: { id: true, fullName: true } },
          },
        }),
        prisma.payment.count({ where }),
      ]);
      paginate(res, data, total, page, limit, 'Payments');
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  refund: (async (req, res, next) => {
    try {
      const auth = requireAuth(req);
      const payment = await prisma.payment.findUnique({
        where: { id: req.params.id },
        include: { appointment: { select: { id: true } } },
      });
      if (!payment) throw Errors.notFound('Payment');
      if (payment.status !== 'SUCCESS') throw Errors.paymentFailed();
      const amount = req.body?.amount ?? payment.amount;
      const refund = await prisma.$transaction((tx) =>
        refundService.createRefund(
          tx,
          payment.id,
          payment.appointment?.id ?? null,
          amount,
          req.body?.reason ?? 'admin refund',
          payment.currency,
          auth.userId,
        ),
      );
      // Admin-initiated refunds are settled immediately in this deployment
      // (no gateway configured); a production setup enqueues the refund job.
      const settled = await refundService.markSuccess(refund.id);
      ok(res, 'Refund processed', settled, 201);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,
};

export const adminRefundController = {
  list: (async (req, res, next) => {
    try {
      const { page, limit } = paging(req);
      const { data, total } = await refundService.list({}, page, limit);
      paginate(res, data, total, page, limit, 'Refunds');
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  // §49: POST /admin/refunds/:id/retry — re-queue a failed/stuck refund.
  retry: (async (req, res, next) => {
    try {
      ok(res, 'Refund retry queued', await refundService.retry(requireAuth(req).userId, req.params.id));
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,
};

export const adminAppointmentController = {
  list: (async (req, res, next) => {
    try {
      const { page, limit } = paging(req);
      const status = str(req.query.status);
      if (status && !APPOINTMENT_STATUSES.includes(status as (typeof APPOINTMENT_STATUSES)[number])) {
        throw Errors.validation([
          { path: ['status'], message: `status must be one of: ${APPOINTMENT_STATUSES.join(', ')}` },
        ]);
      }
      const doctorId = str(req.query.doctorId);
      const patientId = str(req.query.patientId);
      validateUuidFilter('doctorId', doctorId);
      validateUuidFilter('patientId', patientId);
      const from = str(req.query.from);
      const to = str(req.query.to);
      validateDateRange(from, to);
      const where = {
        ...(status ? { status: status as never } : {}),
        ...(doctorId ? { doctorId } : {}),
        ...(patientId ? { patientId } : {}),
        ...(from || to
          ? {
              appointmentDate: {
                ...(from ? { gte: new Date(`${from}T00:00:00.000Z`) } : {}),
                ...(to ? { lte: new Date(`${to}T23:59:59.999Z`) } : {}),
              },
            }
          : {}),
      };
      const [data, total] = await Promise.all([
        prisma.appointment.findMany({
          where,
          orderBy: [{ appointmentDate: 'desc' }, { startTime: 'desc' }],
          skip: (page - 1) * limit,
          take: limit,
          include: {
            patient: { select: { id: true, fullName: true } },
            doctor: { select: { id: true, fullName: true } },
          },
        }),
        prisma.appointment.count({ where }),
      ]);
      paginate(res, data, total, page, limit, 'Appointments');
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  cancel: (async (req, res, next) => {
    try {
      const auth = requireAuth(req);
      const updated = await appointmentService.cancel(
        { userId: auth.userId, role: 'ADMIN' },
        req.params.id,
        req.body?.reason ?? 'cancelled by admin',
      );
      await audit({
        actorId: auth.userId,
        action: 'APPOINTMENT_CANCELLED',
        resource: `appointment_${req.params.id}`,
        resourceId: req.params.id,
      });
      ok(res, 'Appointment cancelled', updated);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  reschedule: (async (req, res, next) => {
    try {
      const auth = requireAuth(req);
      const { appointmentDate, startTime } = req.body as { appointmentDate: string; startTime: string };
      const created = await appointmentService.adminReschedule(
        auth.userId,
        req.params.id,
        appointmentDate,
        startTime,
      );
      await audit({
        actorId: auth.userId,
        action: 'APPOINTMENT_RESCHEDULED',
        resource: `appointment_${req.params.id}`,
        resourceId: req.params.id,
        newValue: { date: appointmentDate, startTime },
      });
      ok(res, 'Appointment rescheduled', created, 201);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,
};

// ---------- MEDICAL RECORDS (admin — limited + audited, guide §26) ----------
export const adminMedicalRecordController = {
  list: (async (req, res, next) => {
    try {
      const auth = requireAuth(req);
      const { page, limit } = paging(req);
      const patientId = str(req.query.patientId);
      const doctorId = str(req.query.doctorId);
      validateUuidFilter('patientId', patientId);
      validateUuidFilter('doctorId', doctorId);
      const filter = {
        type: str(req.query.type),
        patientId,
        doctorId,
      };
      const { data, total } = await medicalRecordService.listForAdmin(filter, page, limit);
      await audit({
        actorId: auth.userId,
        action: 'MEDICAL_RECORD_ACCESS',
        resource: 'medical_records',
        newValue: { ...filter, page, limit, count: data.length },
        ip: req.ip,
        userAgent: req.get('user-agent') ?? undefined,
      });
      paginate(res, data, total, page, limit, 'Medical records');
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  getOne: (async (req, res, next) => {
    try {
      const auth = requireAuth(req);
      const record = await medicalRecordService.getForAdmin(req.params.id);
      await audit({
        actorId: auth.userId,
        action: 'MEDICAL_RECORD_ACCESS',
        resource: `medical_record_${record.id}`,
        resourceId: record.id,
        ip: req.ip,
        userAgent: req.get('user-agent') ?? undefined,
      });
      ok(res, 'Medical record', record);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,
};

export const adminAuditController = {  list: (async (req, res, next) => {
    try {
      const { page, limit } = paging(req);
      const where = req.query.action ? { action: String(req.query.action) } : {};
      const [data, total] = await Promise.all([
        prisma.auditLog.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
        }),
        prisma.auditLog.count({ where }),
      ]);
      paginate(res, data, total, page, limit, 'Audit logs');
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,
};

export const adminPayoutController = {
  list: (async (req, res, next) => {
    try {
      const { page, limit } = paging(req);
      const { data, total } = await earningService.listPayouts(
        page,
        limit,
        str(req.query.status),
      );
      paginate(res, data, total, page, limit, 'Payouts');
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  run: (async (req, res, next) => {
    try {
      ok(
        res,
        'Payout run complete',
        await earningService.runPayout(requireAuth(req).userId, req.params.doctorId),
      );
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  retry: (async (req, res, next) => {
    try {
      ok(
        res,
        'Payout retry complete',
        await earningService.retryPayout(requireAuth(req).userId, req.params.doctorId),
      );
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  sync: (async (req, res, next) => {
    try {
      ok(
        res,
        'Payout status synced',
        await earningService.syncPayout(requireAuth(req).userId, req.params.doctorId),
      );
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,
};

export const adminCouponController = {
  list: (async (req, res, next) => {
    try {
      const { page, limit } = paging(req);
      const { data, total } = await couponAdminService.list(page, limit);
      paginate(res, data, total, page, limit, 'Coupons');
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  create: (async (req, res, next) => {
    try {
      const auth = requireAuth(req);
      const row = await couponAdminService.create(req.body);
      await audit({
        actorId: auth.userId,
        action: 'COUPON_CREATED',
        resource: `coupon_${row.code}`,
        resourceId: row.id,
      });
      ok(res, 'Coupon created', row, 201);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  update: (async (req, res, next) => {
    try {
      const auth = requireAuth(req);
      const row = await couponAdminService.update(req.params.id, req.body);
      await audit({
        actorId: auth.userId,
        action: 'COUPON_UPDATED',
        resource: `coupon_${row.code}`,
        resourceId: row.id,
        newValue: req.body,
      });
      ok(res, 'Coupon updated', row);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  remove: (async (req, res, next) => {
    try {
      const auth = requireAuth(req);
      await couponAdminService.softDelete(req.params.id);
      await audit({
        actorId: auth.userId,
        action: 'COUPON_DELETED',
        resource: `coupon_${req.params.id}`,
        resourceId: req.params.id,
      });
      ok(res, 'Coupon deleted');
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  // Public validate (§49) — dry-run evaluation for the booking UI.
  validate: (async (req, res, next) => {
    try {
      const auth = requireAuth(req);
      const result = await couponService.evaluate(
        req.body.code,
        auth.profileId ?? auth.userId,
        req.body.doctorId,
        req.body.amount,
      );
      ok(res, 'Coupon applies', result);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,
};

export const adminReportController = {
  appointments: (async (req, res, next) => {
    try {
      const groupRaw = str(req.query.groupBy);
      if (groupRaw && groupRaw !== 'day' && groupRaw !== 'month') {
        throw Errors.validation([
          { path: ['groupBy'], message: 'groupBy must be day or month' },
        ]);
      }
      const groupBy = groupRaw === 'month' ? 'month' : 'day';
      const from = str(req.query.from);
      const to = str(req.query.to);
      validateDateRange(from, to);
      ok(
        res,
        'Appointment report',
        await reportService.appointments(from, to, groupBy),
      );
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  revenue: (async (req, res, next) => {
    try {
      const from = str(req.query.from);
      const to = str(req.query.to);
      validateDateRange(from, to);
      ok(res, 'Revenue report', await reportService.revenue(from, to));
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  doctors: (async (_req, res, next) => {
    try {
      ok(res, 'Doctors report', await reportService.doctors());
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  // Combined summary (§33/§49: GET /api/v1/reports + GET /admin/reports).
  summary: (async (req, res, next) => {
    try {
      const from = str(req.query.from);
      const to = str(req.query.to);
      validateDateRange(from, to);
      const [appointments, revenue, doctors] = await Promise.all([
        reportService.appointments(from, to, 'day'),
        reportService.revenue(from, to),
        reportService.doctors(),
      ]);
      ok(res, 'Reports', { appointments, revenue, doctors });
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  export: (async (req, res, next) => {
    try {
      const auth = requireAuth(req);
      const from = str(req.query.from);
      const to = str(req.query.to);
      validateDateRange(from, to);
      await audit({
        actorId: auth.userId,
        action: 'REPORT_EXPORTED',
        resource: 'appointments',
        newValue: { from, to },
      });

      // §33.1: small ranges stream synchronously; large exports run as a
      // report-generation job and notify the admin with a signed URL.
      const rows = await reportService.countAppointments(from, to);
      if (rows > EXPORT_SYNC_ROW_LIMIT) {
        const exportId = randomUUID();
        // Fire-and-forget (§50.3): a Redis outage must not block this request;
        // the job is retried or re-run by an admin when the queue is back.
        void import('../jobs/queues')
          .then(({ reportQueue }) =>
            reportQueue.add(
              'export',
              { adminUserId: auth.userId, from, to, exportId },
              { attempts: 3, backoff: { type: 'exponential', delay: 10000 } },
            ),
          )
          .catch((e: unknown) =>
            logger.warn(`report export enqueue failed: ${(e as Error).message}`),
          );
        res.status(202).json({
          success: true,
          message: 'Export queued — you will be notified when the file is ready',
          data: { exportId, rows },
        });
        return;
      }

      const csv = await reportService.exportAppointmentsCsv(from, to);
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="appointments.csv"');
      res.send(csv);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,
};

// Input schemas are kept next to their usage for admin mutations.
export const adminSchemas = {
  updateSettings: z.object({ key: z.string().min(1).max(64), value: z.unknown() }),
  updateComplaint: z.object({
    status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'REJECTED']).optional(),
    assignedAdmin: z.string().uuid().optional(),
    resolution: z.string().max(2000).optional(),
  }),
  updateReview: z.object({ status: z.enum(['VISIBLE', 'HIDDEN', 'REMOVED']) }),
  refundPayment: z.object({
    amount: z.coerce.number().int().min(1).optional(),
    reason: z.string().max(500).optional(),
  }),
  cancelAppointment: z.object({ reason: z.string().max(500).optional() }),
  rescheduleAppointment: z.object({
    appointmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    startTime: z.string().regex(/^\d{2}:\d{2}$/),
  }),
  createAdmin: z.object({
    email: z.string().email(),
    password: z.string().min(8).max(72),
    fullName: z.string().min(1).max(120),
    roleId: z.string().uuid(),
  }),
  updateAdmin: z.object({
    fullName: z.string().min(1).max(120).optional(),
    roleId: z.string().uuid().optional(),
    isActive: z.boolean().optional(),
  }),
  adminUserUpdate: z.object({
    phone: z.string().min(6).max(20).optional(),
    emailVerified: z.boolean().optional(),
  }),
  adminUserAction: z.object({ reason: z.string().max(500).optional() }),
  cms: z.object({
    slug: z.string().min(1).max(120).regex(/^[a-z0-9-]+$/),
    title: z.string().min(1).max(200),
    body: z.string().min(1),
  }),
  cmsUpdate: z.object({
    title: z.string().min(1).max(200).optional(),
    body: z.string().min(1).optional(),
    status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).optional(),
  }),
};
