import { randomUUID } from 'crypto';
import { prisma } from '../config/prisma';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { AppError, Errors } from '../utils/errors';
import {
  fetchPayoutStatus,
  isRazorpayxConfigured,
  payoutViaGateway,
  type PayoutGatewayStatus,
} from '../utils/payoutGateway';

// Doctor earnings & payouts (guide §30). Earnings are created at payment
// confirmation (§20.3) and never recalculated from current settings (doc §32).

const OPEN_PAYOUT_STATUSES = ['PENDING', 'PROCESSING', 'FAILED', 'ON_HOLD'] as const;
type OpenPayoutStatus = (typeof OPEN_PAYOUT_STATUSES)[number];

const isOpenPayoutStatus = (value: string): value is OpenPayoutStatus =>
  (OPEN_PAYOUT_STATUSES as readonly string[]).includes(value);

const payoutReference = () => `payout_${randomUUID().replace(/-/g, '').slice(0, 32)}`;

export const earningService = {
  async getEarnings(doctorId: string) {
    const [agg, recent] = await Promise.all([
      prisma.doctorEarning.aggregate({
        where: { doctorId, payoutStatus: { in: ['PENDING', 'PROCESSING'] } },
        _sum: { doctorAmount: true, platformFee: true, grossAmount: true },
      }),
      prisma.doctorEarning.findMany({
        where: { doctorId },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
    ]);
    return {
      payable: agg._sum.doctorAmount ?? 0,
      platformFee: agg._sum.platformFee ?? 0,
      gross: agg._sum.grossAmount ?? 0,
      recent,
    };
  },

  async listTransactions(doctorId: string, page: number, limit: number) {
    const where = { doctorId };
    const [data, total] = await Promise.all([
      prisma.doctorEarning.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: { payment: { select: { id: true, transactionId: true, paidAt: true } } },
      }),
      prisma.doctorEarning.count({ where }),
    ]);
    return { data, total };
  },

  async listPayouts(page: number, limit: number, status?: string) {
    const where =
      status && isOpenPayoutStatus(status)
        ? { payoutStatus: status }
        : { payoutStatus: { in: [...OPEN_PAYOUT_STATUSES] } };
    const [data, total] = await Promise.all([
      prisma.doctorEarning.findMany({
        where,
        orderBy: { createdAt: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
        include: { doctor: { select: { id: true, fullName: true } } },
      }),
      prisma.doctorEarning.count({ where }),
    ]);
    return { data, total };
  },

  // Payout run (guide §30): PENDING -> PROCESSING -> PAID/FAILED. Rows are
  // claimed atomically before the gateway call so concurrent admin actions
  // cannot pay the same earnings twice.
  async runPayout(adminId: string, doctorId: string) {
    const doctor = await prisma.doctor.findUnique({
      where: { id: doctorId },
      select: { id: true, payoutFundAccountId: true },
    });
    if (!doctor) throw Errors.notFound('Doctor');

    if (env.PAYOUT_PROVIDER === 'razorpayx' && !isRazorpayxConfigured()) {
      throw new AppError(
        503,
        'PAYOUT_NOT_CONFIGURED',
        'Payout gateway credentials are not configured',
      );
    }
    if (env.PAYOUT_PROVIDER === 'razorpayx' && !doctor.payoutFundAccountId) {
      throw new AppError(
        400,
        'PAYOUT_ACCOUNT_MISSING',
        'Doctor payout fund account is not configured',
      );
    }

    const pending = await prisma.doctorEarning.findMany({
      where: { doctorId, payoutStatus: 'PENDING' },
    });
    if (!pending.length) throw Errors.notFound('Pending earnings');

    const currency = pending[0].currency;
    if (pending.some((row) => row.currency !== currency)) {
      throw new AppError(409, 'PAYOUT_CURRENCY_MISMATCH', 'Earnings use multiple currencies');
    }

    const amount = pending.reduce((sum, row) => sum + row.doctorAmount, 0);
    const reference = payoutReference();

    const claimed = await prisma.$transaction(async (tx) => {
      const result = await tx.doctorEarning.updateMany({
        where: {
          id: { in: pending.map((row) => row.id) },
          payoutStatus: 'PENDING',
        },
        data: {
          payoutStatus: 'PROCESSING',
          payoutReference: reference,
          payoutAttemptedAt: new Date(),
          payoutError: null,
        },
      });
      if (!result.count) return 0;
      await tx.auditLog.create({
        data: {
          actorId: adminId,
          action: 'PAYOUT_STARTED',
          resource: `doctor_${doctorId}`,
          resourceId: doctorId,
          newValue: { count: result.count, amount, currency, reference },
        },
      });
      return result.count;
    });
    if (!claimed) throw Errors.invalidTransition();

    try {
      const gateway = await payoutViaGateway({
        doctorId,
        amount,
        currency,
        referenceId: reference,
        fundAccountId: doctor.payoutFundAccountId,
      });

      const data =
        gateway.status === 'PAID'
          ? {
              payoutStatus: 'PAID' as const,
              paidAt: new Date(),
              payoutGatewayId: gateway.payoutId,
              payoutError: null,
            }
          : gateway.status === 'FAILED'
            ? {
                payoutStatus: 'FAILED' as const,
                payoutGatewayId: gateway.payoutId,
                payoutError: 'Payout gateway reported a failed transfer',
              }
            : {
                payoutStatus: 'PROCESSING' as const,
                payoutGatewayId: gateway.payoutId,
              };

      const updated = await prisma.$transaction(async (tx) => {
        const result = await tx.doctorEarning.updateMany({
          where: { payoutReference: reference },
          data,
        });
        await tx.auditLog.create({
          data: {
            actorId: adminId,
            action:
              gateway.status === 'PAID'
                ? 'PAYOUT_COMPLETED'
                : gateway.status === 'FAILED'
                  ? 'PAYOUT_FAILED'
                  : 'PAYOUT_PROCESSING',
            resource: `doctor_${doctorId}`,
            resourceId: doctorId,
            newValue: {
              count: result.count,
              amount,
              currency,
              reference,
              payoutId: gateway.payoutId,
              simulated: gateway.simulated,
            },
          },
        });
        return result.count;
      });

      return {
        status: gateway.status,
        count: updated,
        paid: gateway.status === 'PAID' ? updated : 0,
        processing: gateway.status === 'PROCESSING' ? updated : 0,
        failed: gateway.status === 'FAILED' ? updated : 0,
        amount,
        currency,
        reference,
        payoutId: gateway.payoutId,
        simulated: gateway.simulated,
      };
    } catch (e) {
      const message = (e as Error).message;
      await prisma.$transaction(async (tx) => {
        const result = await tx.doctorEarning.updateMany({
          where: { payoutReference: reference },
          data: { payoutStatus: 'FAILED', payoutError: message.slice(0, 500) },
        });
        await tx.auditLog.create({
          data: {
            actorId: adminId,
            action: 'PAYOUT_FAILED',
            resource: `doctor_${doctorId}`,
            resourceId: doctorId,
            newValue: { count: result.count, amount, currency, reference, error: message },
          },
        });
      });
      logger.warn(`payout failed for doctor ${doctorId}: ${message}`);
      throw e;
    }
  },

  // Retry moves failed earnings back to PENDING, then reuses the same guarded
  // payout flow so retries are audited and still atomic.
  async retryPayout(adminId: string, doctorId: string) {
    const failed = await prisma.doctorEarning.findMany({
      where: { doctorId, payoutStatus: 'FAILED' },
      select: { id: true },
    });
    if (!failed.length) throw Errors.notFound('Failed payouts');

    const result = await prisma.doctorEarning.updateMany({
      where: { id: { in: failed.map((row) => row.id) }, payoutStatus: 'FAILED' },
      data: { payoutStatus: 'PENDING', payoutError: null },
    });
    await prisma.auditLog.create({
      data: {
        actorId: adminId,
        action: 'PAYOUT_RETRY_QUEUED',
        resource: `doctor_${doctorId}`,
        resourceId: doctorId,
        newValue: { count: result.count },
      },
    });
    return earningService.runPayout(adminId, doctorId);
  },

  // Reconcile a gateway payout that stayed PROCESSING (e.g. queued by the
  // provider). The gateway id is stored on each earning row at run time.
  async syncPayout(adminId: string, doctorId: string) {
    const rows = await prisma.doctorEarning.findMany({
      where: {
        doctorId,
        payoutStatus: 'PROCESSING',
        payoutGatewayId: { not: null },
      },
      select: { payoutGatewayId: true },
    });
    const gatewayIds = [...new Set(rows.map((row) => row.payoutGatewayId).filter(Boolean))] as string[];
    if (!gatewayIds.length) throw Errors.notFound('Processing payouts');

    const results: Array<{ payoutId: string; status: PayoutGatewayStatus; count: number }> = [];
    for (const payoutId of gatewayIds) {
      const gateway = await fetchPayoutStatus(payoutId);
      const data =
        gateway.status === 'PAID'
          ? {
              payoutStatus: 'PAID' as const,
              paidAt: new Date(),
              payoutError: null,
            }
          : gateway.status === 'FAILED'
            ? {
                payoutStatus: 'FAILED' as const,
                payoutError: 'Payout gateway reported a failed transfer',
              }
            : { payoutStatus: 'PROCESSING' as const };

      const result = await prisma.doctorEarning.updateMany({
        where: { doctorId, payoutGatewayId: payoutId, payoutStatus: 'PROCESSING' },
        data,
      });
      await prisma.auditLog.create({
        data: {
          actorId: adminId,
          action: gateway.status === 'PAID' ? 'PAYOUT_COMPLETED' : 'PAYOUT_SYNCED',
          resource: `doctor_${doctorId}`,
          resourceId: doctorId,
          newValue: {
            count: result.count,
            payoutId,
            status: gateway.status,
            simulated: gateway.simulated,
          },
        },
      });
      results.push({ payoutId, status: gateway.status, count: result.count });
    }
    return { results };
  },

  // §47.1: dashboard chart series — appointments by status and doctor revenue
  // per day over the requested window (raw aggregates; counts cast to int so
  // the JSON response never carries BigInt).
  async getDashboardCharts(doctorId: string, days: number) {
    const from = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const [appointments, revenue] = await Promise.all([
      prisma.$queryRaw<Array<{ bucket: Date; status: string; count: number }>>`
        SELECT date_trunc('day', appointment_date) AS bucket,
               status::text AS status,
               COUNT(*)::int AS count
        FROM appointments
        WHERE doctor_id = ${doctorId}::uuid AND created_at >= ${from}
        GROUP BY 1, 2
        ORDER BY 1 ASC`,
      prisma.$queryRaw<Array<{ bucket: Date; revenue: number }>>`
        SELECT date_trunc('day', created_at) AS bucket,
               COALESCE(SUM(doctor_amount), 0)::int AS revenue
        FROM doctor_earnings
        WHERE doctor_id = ${doctorId}::uuid AND created_at >= ${from}
        GROUP BY 1
        ORDER BY 1 ASC`,
    ]);
    return { from, days, appointments, revenue };
  },
};
