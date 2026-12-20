import { prisma } from '../config/prisma';
import { Errors } from '../utils/errors';
import { DOCTOR_PUBLIC_SELECT } from './search.service';

// Admin dashboard (guide §32.1) and role dashboards (guide §47).

// Appointment dates are stored as UTC midnight of the calendar day, so every
// "today"/"upcoming" comparison must use UTC midnight too (using local midnight
// hid same-day appointments once the clock passed 00:00 local).
function startOfTodayUtc() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function rangeFrom(range: string, from?: string, to?: string) {
  const now = new Date();
  const startOfToday = new Date(now.toDateString());
  switch (range) {
    case 'yesterday': {
      const y = new Date(startOfToday);
      y.setDate(y.getDate() - 1);
      return { from: y, to: startOfToday };
    }
    case '7d': {
      const f = new Date(startOfToday);
      f.setDate(f.getDate() - 7);
      return { from: f, to: now };
    }
    case '30d': {
      const f = new Date(startOfToday);
      f.setDate(f.getDate() - 30);
      return { from: f, to: now };
    }
    case 'month': {
      const f = new Date(now.getFullYear(), now.getMonth(), 1);
      return { from: f, to: now };
    }
    case 'custom':
      return { from: from ? new Date(from) : startOfToday, to: to ? new Date(to) : now };
    case 'today':
    default:
      return { from: startOfToday, to: now };
  }
}

export const dashboardService = {
  async getAdminDashboard(range: string, from?: string, to?: string) {
    if (!['today', 'yesterday', '7d', '30d', 'month', 'custom'].includes(range)) {
      throw Errors.validation([
        {
          path: ['range'],
          message: 'range must be one of: today, yesterday, 7d, 30d, month, custom',
        },
      ]);
    }
    if (range === 'custom') {
      const parsedFrom = from ? new Date(from) : null;
      const parsedTo = to ? new Date(to) : null;
      if ((parsedFrom && Number.isNaN(parsedFrom.getTime())) || (parsedTo && Number.isNaN(parsedTo.getTime()))) {
        throw Errors.validation([{ path: ['from'], message: 'Invalid custom date range' }]);
      }
      if (parsedFrom && parsedTo && parsedFrom > parsedTo) {
        throw Errors.validation([{ path: ['to'], message: 'to must be after from' }]);
      }
    }
    const r = rangeFrom(range, from, to);
    const today = startOfTodayUtc();

    const [
      patients,
      doctors,
      verified,
      pending,
      todayAppts,
      completed,
      cancelled,
      revenue,
      refunds,
      openComplaints,
      platformCommission,
    ] = await Promise.all([
      prisma.patient.count({ where: { deletedAt: null } }),
      prisma.doctor.count({ where: { deletedAt: null } }),
      prisma.doctor.count({ where: { verificationStatus: 'VERIFIED' } }),
      prisma.doctor.count({ where: { verificationStatus: 'PENDING' } }),
      prisma.appointment.count({ where: { appointmentDate: today } }),
      prisma.appointment.count({
        where: { status: 'COMPLETED', createdAt: { gte: r.from, lte: r.to } },
      }),
      prisma.appointment.count({
        where: {
          status: {
            in: ['CANCELLED_BY_PATIENT', 'CANCELLED_BY_DOCTOR', 'CANCELLED_BY_ADMIN'],
          },
          createdAt: { gte: r.from, lte: r.to },
        },
      }),
      prisma.payment.aggregate({
        where: { status: 'SUCCESS', createdAt: { gte: r.from, lte: r.to } },
        _sum: { amount: true },
      }),
      prisma.refund.aggregate({
        where: { status: 'SUCCESS', requestedAt: { gte: r.from, lte: r.to } },
        _sum: { amount: true },
      }),
      prisma.complaint.count({ where: { status: 'OPEN' } }),
      prisma.doctorEarning.aggregate({
        where: { createdAt: { gte: r.from, lte: r.to } },
        _sum: { platformFee: true },
      }),
    ]);

    return {
      range,
      from: r.from,
      to: r.to,
      patients,
      doctors,
      verified,
      pending,
      todayAppts,
      completed,
      cancelled,
      revenue: revenue._sum.amount ?? 0,
      platformCommission: platformCommission._sum.platformFee ?? 0,
      refunds: refunds._sum.amount ?? 0,
      openComplaints,
    };
  },

  // Doctor dashboard (guide §47.1).
  async getDoctorDashboard(doctorId: string) {
    const today = startOfTodayUtc();
    const [todays, upcoming, completed, cancelled, uniquePatients, revenue, recentReviews] =
      await Promise.all([
        prisma.appointment.count({
          where: {
            doctorId,
            appointmentDate: today,
            status: { in: ['CONFIRMED', 'PENDING_PAYMENT'] },
          },
        }),
        prisma.appointment.count({
          where: { doctorId, status: 'CONFIRMED', appointmentDate: { gte: today } },
        }),
        prisma.appointment.count({ where: { doctorId, status: 'COMPLETED' } }),
        prisma.appointment.count({
          where: {
            doctorId,
            status: { in: ['CANCELLED_BY_PATIENT', 'CANCELLED_BY_DOCTOR', 'CANCELLED_BY_ADMIN'] },
          },
        }),
        prisma.appointment.findMany({
          where: { doctorId },
          distinct: ['patientId'],
          select: { patientId: true },
        }),
        prisma.doctorEarning.aggregate({ where: { doctorId }, _sum: { doctorAmount: true } }),
        prisma.review.findMany({
          where: { doctorId, status: 'VISIBLE' },
          orderBy: { createdAt: 'desc' },
          take: 5,
          select: { id: true, rating: true, comment: true, createdAt: true },
        }),
      ]);

    return {
      cards: {
        todays,
        upcoming,
        completed,
        cancelled,
        patients: uniquePatients.length,
        revenue: revenue._sum.doctorAmount ?? 0,
      },
      recentReviews,
    };
  },

  // Patient dashboard (guide §47.2 / doc §90): upcoming appointment,
  // recommended doctors, recent medical records, recent prescriptions.
  async getPatientDashboard(patientId: string, userId: string) {
    const today = startOfTodayUtc();
    const [
      upcoming,
      completed,
      prescriptionCount,
      unread,
      recommendedDoctors,
      recentMedicalRecords,
      recentPrescriptions,
    ] = await Promise.all([
      prisma.appointment.findFirst({
        where: { patientId, status: 'CONFIRMED', appointmentDate: { gte: today } },
        orderBy: [{ appointmentDate: 'asc' }, { startTime: 'asc' }],
        include: { doctor: { select: { id: true, fullName: true, clinicName: true } } },
      }),
      prisma.appointment.count({ where: { patientId, status: 'COMPLETED' } }),
      prisma.prescription.count({ where: { patientId, isPublished: true } }),
      prisma.notification.count({ where: { userId, readAt: null } }),
      prisma.doctor.findMany({
        where: { deletedAt: null, isActive: true, verificationStatus: 'VERIFIED' },
        orderBy: [{ ratingAvg: 'desc' }, { ratingCount: 'desc' }],
        take: 4,
        select: DOCTOR_PUBLIC_SELECT,
      }),
      prisma.medicalRecord.findMany({
        where: { patientId },
        orderBy: { createdAt: 'desc' },
        take: 5,
      }),
      prisma.prescription.findMany({
        where: { patientId, isPublished: true },
        orderBy: { createdAt: 'desc' },
        take: 5,
        include: {
          items: true,
          doctor: { select: { id: true, fullName: true } },
        },
      }),
    ]);
    return {
      cards: {
        upcoming,
        completed,
        prescriptions: prescriptionCount,
        unread,
      },
      upcomingAppointment: upcoming,
      recommendedDoctors,
      recentMedicalRecords,
      recentPrescriptions,
    };
  },
};
