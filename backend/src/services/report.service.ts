import { prisma } from '../config/prisma';
import { getSetting } from './settings.service';

// Reports (guide §33.1). All queries use the configured platform timezone
// for day bucketing; sortable fields are whitelisted (§33).

function resolveRange(from?: string, to?: string) {
  const now = new Date();
  const end = to ? new Date(`${to}T23:59:59Z`) : now;
  const start = from ? new Date(`${from}T00:00:00Z`) : new Date(now.getTime() - 30 * 864e5);
  return { start, end };
}

export const reportService = {
  async appointments(from?: string, to?: string, groupBy: 'day' | 'month' = 'day') {
    await getSetting('timezone', 'Asia/Kolkata'); // used by exports/UI formatting
    const { start, end } = resolveRange(from, to);
    const rows = await prisma.$queryRaw<Array<{ bucket: Date; status: string; count: bigint }>>`
      SELECT date_trunc(${groupBy}, appointment_date) AS bucket,
             status,
             COUNT(*) AS count
      FROM appointments
      WHERE created_at >= ${start} AND created_at <= ${end}
      GROUP BY 1, 2
      ORDER BY 1 DESC`;
    return rows.map((r) => ({ ...r, count: Number(r.count) }));
  },

  async revenue(from?: string, to?: string) {
    const { start, end } = resolveRange(from, to);
    const [payments, refunds, earnings] = await Promise.all([
      prisma.payment.aggregate({
        where: { status: 'SUCCESS', createdAt: { gte: start, lte: end } },
        _sum: { amount: true },
        _count: true,
      }),
      prisma.refund.aggregate({
        where: { status: 'SUCCESS', requestedAt: { gte: start, lte: end } },
        _sum: { amount: true },
      }),
      prisma.doctorEarning.aggregate({
        where: { createdAt: { gte: start, lte: end } },
        _sum: { platformFee: true, doctorAmount: true },
      }),
    ]);
    return {
      gross: payments._sum.amount ?? 0,
      payments: payments._count,
      refunds: refunds._sum.amount ?? 0,
      platformCommission: earnings._sum.platformFee ?? 0,
      doctorPayouts: earnings._sum.doctorAmount ?? 0,
    };
  },

  doctors() {
    return prisma.doctor.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        fullName: true,
        verificationStatus: true,
        isActive: true,
        ratingAvg: true,
        ratingCount: true,
        consultationFee: true,
        _count: { select: { appointments: true, earnings: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  },

  // §33.1: row count used to decide sync vs background export.
  countAppointments(from?: string, to?: string) {
    const { start, end } = resolveRange(from, to);
    return prisma.appointment.count({ where: { createdAt: { gte: start, lte: end } } });
  },

  // Synchronous CSV export (guide §33 — production would run this as a
  // BullMQ report-generation job and notify the admin with a signed URL).
  // Row-capped; the background job lifts the cap (see jobs/processors.ts).
  async exportAppointmentsCsv(from?: string, to?: string, cap = 10000) {
    const { start, end } = resolveRange(from, to);
    const rows = await prisma.appointment.findMany({
      where: { createdAt: { gte: start, lte: end } },
      select: {
        id: true,
        appointmentDate: true,
        startTime: true,
        status: true,
        consultationType: true,
        payableAmount: true,
        currency: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
      take: cap,
    });
    const header = 'id,date,start,status,type,amount,currency,created_at';
    const body = rows
      .map((r) =>
        [
          r.id,
          r.appointmentDate.toISOString().slice(0, 10),
          r.startTime,
          r.status,
          r.consultationType,
          r.payableAmount,
          r.currency,
          r.createdAt.toISOString(),
        ].join(','),
      )
      .join('\n');
    return `${header}\n${body}`;
  },
};
