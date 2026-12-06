import { describe, it, expect, beforeEach } from 'vitest';
import crypto from 'crypto';
import { api, tokenFor, authHeader } from '../helpers/app';
import {
  resetDb,
  createPatient,
  createVerifiedDoctor,
  createSuperAdmin,
  nextWeekday,
  uniq,
} from '../helpers/db';
import { prisma } from '../../src/config/prisma';

// Follow-up coverage (guide §20.3/§29.2 coupons, §31.1 notification events,
// §18.2 AUTO_FLAG leave alerts, §42.3 catalog cache, §47.1 dashboard charts,
// §33.1 background export).

const sign = (orderId: string, txnId: string) =>
  crypto.createHmac('sha256', 'test_webhook_secret').update(`${orderId}.${txnId}`).digest('hex');

// Assertive book+confirm helper: surfaces the failing step instead of a
// confusing null later.
async function confirmedBooking(
  doctorId: string,
  patientProfileId: string,
  patientUserId: string,
  date: string,
  startTime = '09:00',
  couponCode?: string,
) {
  const create = await api()
    .post('/api/v1/appointments')
    .set(authHeader(tokenFor({ id: patientUserId, role: 'PATIENT' }, patientProfileId)))
    .send({
      doctorId,
      appointmentDate: date,
      startTime,
      consultationType: 'IN_PERSON',
      ...(couponCode ? { couponCode } : {}),
    });
  if (create.status !== 201) {
    throw new Error(`booking failed: ${create.status} ${JSON.stringify(create.body)}`);
  }
  const { paymentId, orderId } = create.body.data;
  const txnId = `txn_${Date.now()}`;
  const verify = await api()
    .post('/api/v1/payments/verify')
    .set(authHeader(tokenFor({ id: patientUserId, role: 'PATIENT' }, patientProfileId)))
    .send({ paymentId, txnId, signature: sign(orderId, txnId) });
  if (verify.status !== 200) {
    throw new Error(`verify failed: ${verify.status} ${JSON.stringify(verify.body)}`);
  }
  const appointment = await prisma.appointment.findFirst({
    where: { doctorId, startTime },
    orderBy: { createdAt: 'desc' },
  });
  if (!appointment) throw new Error('appointment row missing after confirm');
  return {
    appointment,
    createBody: create.body.data,
    token: tokenFor({ id: patientUserId, role: 'PATIENT' }, patientProfileId),
  };
}

const superAdmin = async () => {
  const { user } = await createSuperAdmin();
  return { user, header: authHeader(tokenFor({ id: user.id, role: 'SUPER_ADMIN' })) };
};

async function seedCoupon(overrides: Record<string, unknown> = {}) {
  return prisma.coupon.create({
    data: {
      code: uniq('CUP').toUpperCase().slice(0, 16),
      discountType: 'FLAT',
      discountValue: 10000, // 100.00 off the 500.00 consultation fee
      minimumOrder: 0,
      perUserLimit: 1,
      startAt: new Date(Date.now() - 3600_000),
      expiresAt: new Date(Date.now() + 7 * 86400_000),
      isActive: true,
      ...overrides,
    },
  });
}

describe('COUPON REDEMPTION AT CONFIRMATION (§20.3 / §29.2)', () => {
  beforeEach(resetDb);

  it('persists couponId/discountAmount and redeems atomically on confirm', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const { user, patient } = await createPatient();
    const coupon = await seedCoupon();
    const date = nextWeekday('MONDAY');

    const { appointment, createBody } = await confirmedBooking(
      doctor.id,
      patient.id,
      user.id,
      date,
      '09:00',
      coupon.code,
    );

    // Server-side pricing carried all the way to the confirmed appointment.
    expect(createBody.payable).toBe(40000);
    expect(createBody.discount).toBe(10000);
    expect(appointment.fee).toBe(50000); // gross fee
    expect(appointment.discountAmount).toBe(10000);
    expect(appointment.payableAmount).toBe(40000);
    expect(appointment.couponId).toBe(coupon.id);

    // §29.2: redemption row + atomic usage counter.
    const redemption = await prisma.couponRedemption.findFirst({
      where: { couponId: coupon.id, appointmentId: appointment.id },
    });
    expect(redemption).not.toBeNull();
    expect(redemption?.amount).toBe(10000);
    const after = await prisma.coupon.findUnique({ where: { id: coupon.id } });
    expect(after?.usedCount).toBe(1);
  });

  it('enforces the per-user limit after redemption', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const { user, patient } = await createPatient();
    const coupon = await seedCoupon();
    const date = nextWeekday('MONDAY');

    await confirmedBooking(doctor.id, patient.id, user.id, date, '09:00', coupon.code);

    // Same patient, later slot — perUserLimit = 1 rejects at booking time.
    const second = await api()
      .post('/api/v1/appointments')
      .set(authHeader(tokenFor({ id: user.id, role: 'PATIENT' }, patient.id)))
      .send({
        doctorId: doctor.id,
        appointmentDate: date,
        startTime: '10:00',
        consultationType: 'IN_PERSON',
        couponCode: coupon.code,
      });
    expect(second.status).toBe(400);
    expect(second.body.code).toBe('COUPON_USER_LIMIT');
  });

  it('enforces the global usage limit across patients', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const { user, patient } = await createPatient();
    const coupon = await seedCoupon({ usageLimit: 1 });
    const date = nextWeekday('MONDAY');

    await confirmedBooking(doctor.id, patient.id, user.id, date, '09:00', coupon.code);

    const other = await createPatient();
    const second = await api()
      .post('/api/v1/appointments')
      .set(authHeader(tokenFor({ id: other.user.id, role: 'PATIENT' }, other.patient.id)))
      .send({
        doctorId: doctor.id,
        appointmentDate: date,
        startTime: '10:00',
        consultationType: 'IN_PERSON',
        couponCode: coupon.code,
      });
    expect(second.status).toBe(400);
    expect(second.body.code).toBe('COUPON_EXHAUSTED');
  });
});

describe('NOTIFICATION EVENTS (§31.1)', () => {
  beforeEach(resetDb);

  it('dispatches APPOINTMENT_CREATED and PAYMENT_SUCCESS around the booking flow', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const { user, patient } = await createPatient();
    const date = nextWeekday('MONDAY');

    const create = await api()
      .post('/api/v1/appointments')
      .set(authHeader(tokenFor({ id: user.id, role: 'PATIENT' }, patient.id)))
      .send({ doctorId: doctor.id, appointmentDate: date, startTime: '09:00', consultationType: 'IN_PERSON' });
    expect(create.status).toBe(201);

    // In-app row exists as soon as the booking request is recorded.
    const created = await prisma.notification.findFirst({
      where: { userId: user.id, type: 'APPOINTMENT_CREATED' },
    });
    expect(created).not.toBeNull();

    const { paymentId, orderId } = create.body.data;
    const txnId = `txn_${Date.now()}`;
    const verify = await api()
      .post('/api/v1/payments/verify')
      .set(authHeader(tokenFor({ id: user.id, role: 'PATIENT' }, patient.id)))
      .send({ paymentId, txnId, signature: sign(orderId, txnId) });
    expect(verify.status).toBe(200);

    const paid = await prisma.notification.findFirst({
      where: { userId: user.id, type: 'PAYMENT_SUCCESS' },
    });
    expect(paid).not.toBeNull();
  });

  it('marks the payment FAILED and dispatches PAYMENT_FAILED on bad signature', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const { user, patient } = await createPatient();
    const date = nextWeekday('MONDAY');

    const create = await api()
      .post('/api/v1/appointments')
      .set(authHeader(tokenFor({ id: user.id, role: 'PATIENT' }, patient.id)))
      .send({ doctorId: doctor.id, appointmentDate: date, startTime: '09:00', consultationType: 'IN_PERSON' });
    const { paymentId, orderId } = create.body.data;

    const bad = await api()
      .post('/api/v1/payments/verify')
      .set(authHeader(tokenFor({ id: user.id, role: 'PATIENT' }, patient.id)))
      .send({ paymentId, txnId: 'txn_bad', signature: 'deadbeef' });
    expect(bad.status).toBe(400);

    const payment = await prisma.payment.findUnique({ where: { orderId } });
    expect(payment?.status).toBe('FAILED');
    const failed = await prisma.notification.findFirst({
      where: { userId: user.id, type: 'PAYMENT_FAILED' },
    });
    expect(failed).not.toBeNull();
  });

  it('dispatches ACCOUNT_CREATED on registration', async () => {
    const email = uniq('reg');
    const res = await api()
      .post('/api/v1/auth/register/patient')
      .send({ fullName: 'New User', email, password: 'Password123!' });
    expect(res.status).toBe(201);

    const user = await prisma.user.findUnique({ where: { email } });
    expect(user).not.toBeNull();
    const notif = await prisma.notification.findFirst({
      where: { userId: user!.id, type: 'ACCOUNT_CREATED' },
    });
    expect(notif).not.toBeNull();
    const verifyMail = await prisma.notification.findFirst({
      where: { userId: user!.id, type: 'EMAIL_VERIFICATION' },
    });
    expect(verifyMail).not.toBeNull();
  });
});

describe('AUTO_FLAG LEAVE ALERTS (§18.2)', () => {
  beforeEach(resetDb);

  it('notifies affected patient AND admins with correct user ids', async () => {
    // Set the policy through the admin settings endpoint so the in-memory
    // settings cache is invalidated along with the DB row.
    const { header, user: admin } = await superAdmin();
    const setPolicy = await api()
      .patch('/api/v1/admin/settings')
      .set(header)
      .send({ key: 'leave_policy', value: 'AUTO_FLAG' });
    expect(setPolicy.status).toBe(200);

    const { doctor, user: docUser } = await createVerifiedDoctor('MONDAY');
    const { user, patient } = await createPatient();
    const date = nextWeekday('MONDAY');
    const { appointment } = await confirmedBooking(doctor.id, patient.id, user.id, date);

    const leave = await api()
      .post('/api/v1/doctors/me/leaves')
      .set(authHeader(tokenFor({ id: docUser.id, role: 'DOCTOR' }, doctor.id)))
      .send({
        leaveStart: `${date}T00:00:00.000Z`,
        leaveEnd: `${date}T23:59:59.999Z`,
        reason: 'emergency',
      });
    expect(leave.status).toBe(201);
    expect(leave.body.data.affectsBooked).toBe(true);

    // Patient notification must target the USER id, not the profile id.
    const patientNotif = await prisma.notification.findFirst({
      where: { userId: user.id, type: 'LEAVE_CONFLICT' },
    });
    expect(patientNotif).not.toBeNull();
    expect(patientNotif?.data).toHaveProperty('appointmentIds');

    // Admin team is alerted too (guide §18.2: notify patient & admin).
    const adminNotif = await prisma.notification.findFirst({
      where: { userId: admin.id, type: 'LEAVE_CONFLICT' },
    });
    expect(adminNotif).not.toBeNull();

    // No notification landed on the raw profile id (previous bug).
    const misrouted = await prisma.notification.findFirst({ where: { userId: patient.id } });
    expect(misrouted).toBeNull();
    void appointment;
  });
});

describe('SPECIALIZATION CATALOG CACHE (§42.3)', () => {
  beforeEach(resetDb);

  it('public list stays correct across create/update/delete invalidation', async () => {
    const { header } = await superAdmin();

    const created = await api()
      .post('/api/v1/admin/specializations')
      .set(header)
      .send({ name: 'Cardiology' });
    expect(created.status).toBe(201);

    let list = await api().get('/api/v1/specializations');
    expect(list.status).toBe(200);
    expect(list.body.data.some((s: { slug: string }) => s.slug === 'cardiology')).toBe(true);

    const updated = await api()
      .patch(`/api/v1/admin/specializations/${created.body.data.id}`)
      .set(header)
      .send({ icon: 'heart.svg' });
    expect(updated.status).toBe(200);

    list = await api().get('/api/v1/specializations');
    expect(list.status).toBe(200);
    expect(
      list.body.data.some((s: { icon: string | null }) => s.icon === 'heart.svg'),
    ).toBe(true);

    const removed = await api()
      .delete(`/api/v1/admin/specializations/${created.body.data.id}`)
      .set(header);
    expect(removed.status).toBe(200);

    list = await api().get('/api/v1/specializations');
    expect(list.status).toBe(200);
    expect(list.body.data.some((s: { slug: string }) => s.slug === 'cardiology')).toBe(false);
  });
});

describe('DOCTOR DASHBOARD CHARTS (§47.1)', () => {
  beforeEach(resetDb);

  it('GET /doctors/me/dashboard/charts returns time-series buckets', async () => {
    const { doctor, user } = await createVerifiedDoctor('MONDAY');
    const { user: patientUser, patient } = await createPatient();
    const date = nextWeekday('MONDAY');
    await confirmedBooking(doctor.id, patient.id, patientUser.id, date);

    const res = await api()
      .get('/api/v1/doctors/me/dashboard/charts?range=7d')
      .set(authHeader(tokenFor({ id: user.id, role: 'DOCTOR' }, doctor.id)));
    expect(res.status).toBe(200);
    expect(res.body.data.days).toBe(7);
    expect(Array.isArray(res.body.data.appointments)).toBe(true);
    expect(Array.isArray(res.body.data.revenue)).toBe(true);
    // The confirmed booking shows up in the appointments series.
    const counts = res.body.data.appointments.reduce(
      (sum: number, row: { count: number }) => sum + row.count,
      0,
    );
    expect(counts).toBeGreaterThanOrEqual(1);
    void user;
  });
});

describe('BACKGROUND REPORT EXPORT (§33.1)', () => {
  beforeEach(resetDb);

  it('queues a job (202) when the range exceeds the sync row limit', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const { user, patient } = await createPatient();

    // Seed >1000 completed appointments (COMPLETED is excluded from the
    // partial unique booking index, so bulk insert is safe).
    const past = new Date(Date.now() - 3 * 86400_000);
    const rows = Array.from({ length: 1005 }, (_, i) => ({
      patientId: patient.id,
      doctorId: doctor.id,
      appointmentDate: past,
      startTime: '09:00',
      endTime: '09:20',
      consultationType: 'IN_PERSON' as const,
      status: 'COMPLETED' as const,
      fee: 50000,
      payableAmount: 50000,
      currency: 'INR',
    }));
    await prisma.appointment.createMany({ data: rows });
    void user;

    const { header } = await superAdmin();
    const res = await api()
      .post('/api/v1/reports/export?from=2020-01-01&to=2030-12-31')
      .set(header);
    expect(res.status).toBe(202);
    expect(res.body.data.rows).toBeGreaterThan(1000);
    expect(res.body.data.exportId).toBeTruthy();

    const audit = await prisma.auditLog.findFirst({ where: { action: 'REPORT_EXPORTED' } });
    expect(audit).not.toBeNull();
  });
});