import { describe, it, expect, beforeEach } from 'vitest';
import { randomUUID } from 'crypto';
import { api, tokenFor, authHeader } from '../helpers/app';
import { resetDb, createAdmin, createPatient, createVerifiedDoctor } from '../helpers/db';
import { prisma } from '../../src/config/prisma';

// §30 payout lifecycle: PENDING -> PROCESSING -> PAID/FAILED, admin retries
// and reconciliation of provider-queued payouts.

async function seedEarning(doctorId: string, patientId: string, amount = 45000) {
  const payment = await prisma.payment.create({
    data: {
      patientId,
      doctorId,
      gateway: 'razorpay',
      orderId: `order_${randomUUID()}`,
      transactionId: `pay_${randomUUID()}`,
      amount: 50000,
      currency: 'INR',
      status: 'SUCCESS',
      paidAt: new Date(),
    },
  });
  return prisma.doctorEarning.create({
    data: {
      doctorId,
      paymentId: payment.id,
      appointmentId: randomUUID(),
      grossAmount: 50000,
      platformFee: 5000,
      taxAmount: 0,
      doctorAmount: amount,
      currency: 'INR',
    },
  });
}

async function adminHeader(permissions: string[]) {
  const { user } = await createAdmin(permissions);
  return authHeader(tokenFor({ id: user.id, role: 'ADMIN' }));
}

describe('DOCTOR PAYOUTS (§30)', () => {
  beforeEach(resetDb);

  it('runs pending earnings through PROCESSING to PAID and audits the run', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const { patient } = await createPatient();
    const first = await seedEarning(doctor.id, patient.id);
    const second = await seedEarning(doctor.id, patient.id, 27000);
    const header = await adminHeader(['payments.read', 'payments.refund']);

    const list = await api()
      .get('/api/v1/admin/payouts')
      .set(header);
    expect(list.status).toBe(200);
    expect(list.body.pagination.total).toBe(2);

    const run = await api()
      .post(`/api/v1/admin/payouts/${doctor.id}/run`)
      .set(header);
    expect(run.status).toBe(200);
    expect(run.body.data).toMatchObject({
      status: 'PAID',
      paid: 2,
      amount: 72000,
      currency: 'INR',
      simulated: true,
    });

    const rows = await prisma.doctorEarning.findMany({ where: { doctorId: doctor.id } });
    expect(rows.every((row) => row.payoutStatus === 'PAID')).toBe(true);
    expect(rows.every((row) => row.paidAt instanceof Date)).toBe(true);
    expect(rows.every((row) => Boolean(row.payoutReference))).toBe(true);
    expect(rows.every((row) => row.payoutGatewayId?.startsWith('manual_'))).toBe(true);

    const audit = await prisma.auditLog.findFirst({
      where: { action: 'PAYOUT_COMPLETED', resourceId: doctor.id },
    });
    expect(audit).not.toBeNull();
    expect(audit?.newValue).toMatchObject({ count: 2, amount: 72000 });

    const rerun = await api()
      .post(`/api/v1/admin/payouts/${doctor.id}/run`)
      .set(header);
    expect(rerun.status).toBe(404);

    const paidList = await api()
      .get('/api/v1/admin/payouts')
      .set(header);
    expect(paidList.body.pagination.total).toBe(0);

    expect(first.id).not.toBe(second.id);
  });

  it('retries FAILED earnings and clears the previous error', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const { patient } = await createPatient();
    const earning = await seedEarning(doctor.id, patient.id);
    await prisma.doctorEarning.update({
      where: { id: earning.id },
      data: { payoutStatus: 'FAILED', payoutError: 'provider timeout' },
    });
    const header = await adminHeader(['payments.read', 'payments.refund']);

    const failed = await api()
      .get('/api/v1/admin/payouts?status=FAILED')
      .set(header);
    expect(failed.status).toBe(200);
    expect(failed.body.data).toHaveLength(1);

    const retry = await api()
      .post(`/api/v1/admin/payouts/${doctor.id}/retry`)
      .set(header);
    expect(retry.status).toBe(200);
    expect(retry.body.data).toMatchObject({ status: 'PAID', paid: 1 });

    const updated = await prisma.doctorEarning.findUnique({ where: { id: earning.id } });
    expect(updated?.payoutStatus).toBe('PAID');
    expect(updated?.payoutError).toBeNull();
  });

  it('reconciles a provider-queued payout by gateway id', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const { patient } = await createPatient();
    const earning = await seedEarning(doctor.id, patient.id);
    await prisma.doctorEarning.update({
      where: { id: earning.id },
      data: {
        payoutStatus: 'PROCESSING',
        payoutGatewayId: 'manual_queued_1',
        payoutReference: 'payout_queued_1',
      },
    });
    const header = await adminHeader(['payments.read', 'payments.refund']);

    const sync = await api()
      .post(`/api/v1/admin/payouts/${doctor.id}/sync`)
      .set(header);
    expect(sync.status).toBe(200);
    expect(sync.body.data.results).toEqual([
      expect.objectContaining({ payoutId: 'manual_queued_1', status: 'PAID', count: 1 }),
    ]);

    const updated = await prisma.doctorEarning.findUnique({ where: { id: earning.id } });
    expect(updated?.payoutStatus).toBe('PAID');
  });
});
