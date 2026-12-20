import { describe, it, expect, beforeEach } from 'vitest';
import crypto from 'crypto';
import { api, tokenFor, authHeader } from '../helpers/app';
import {
  resetDb,
  createPatient,
  createVerifiedDoctor,
  createAdmin,
  nextWeekday,
  uniq,
} from '../helpers/db';
import { prisma } from '../../src/config/prisma';
import { hashToken } from '../../src/utils/tokens';
import { setSetting } from '../../src/services/settings.service';

const sign = (orderId: string, txnId: string) =>
  crypto.createHmac('sha256', 'test_webhook_secret').update(`${orderId}.${txnId}`).digest('hex');

const webhookSign = (raw: string) =>
  crypto.createHmac('sha256', 'test_webhook_secret').update(raw).digest('hex');

async function book(
  doctorId: string,
  patientId: string,
  userId: string,
  date: string,
  startTime = '09:00',
  couponCode?: string,
) {
  const res = await api()
    .post('/api/v1/appointments')
    .set(authHeader(tokenFor({ id: userId, role: 'PATIENT' }, patientId)))
    .send({
      doctorId,
      appointmentDate: date,
      startTime,
      consultationType: 'IN_PERSON',
      ...(couponCode ? { couponCode } : {}),
    });
  return res;
}

async function confirm(
  patientId: string,
  userId: string,
  paymentId: string,
  orderId: string,
) {
  const txnId = `txn_${paymentId}`;
  return api()
    .post('/api/v1/payments/verify')
    .set(authHeader(tokenFor({ id: userId, role: 'PATIENT' }, patientId)))
    .send({ paymentId, txnId, signature: sign(orderId, txnId) });
}

async function confirmedBooking(
  doctorId: string,
  patientId: string,
  userId: string,
  date: string,
  startTime = '09:00',
) {
  const create = await book(doctorId, patientId, userId, date, startTime);
  expect(create.status).toBe(201);
  const { paymentId, orderId } = create.body.data;
  const verified = await confirm(patientId, userId, paymentId, orderId);
  expect(verified.status).toBe(200);
  const appointmentId = verified.body.data.appointmentId as string;
  const appointment = await prisma.appointment.findUniqueOrThrow({ where: { id: appointmentId } });
  const payment = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } });
  return { appointment, payment, orderId };
}

describe('AUDIT REGRESSIONS — payment integrity', () => {
  beforeEach(resetDb);

  it('reschedule moves payment/earning links and later cancellation refunds them', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const { user, patient } = await createPatient();
    const date = nextWeekday('MONDAY');
    const { appointment, payment } = await confirmedBooking(doctor.id, patient.id, user.id, date);

    const res = await api()
      .post(`/api/v1/appointments/${appointment.id}/reschedule`)
      .set(authHeader(tokenFor({ id: user.id, role: 'PATIENT' }, patient.id)))
      .send({ appointmentDate: date, startTime: '10:00' });
    expect(res.status).toBe(201);
    const newId = res.body.data.id as string;

    const movedPayment = await prisma.payment.findUnique({ where: { id: payment.id } });
    expect(movedPayment?.appointmentId).toBe(newId);
    const earning = await prisma.doctorEarning.findFirst({ where: { paymentId: payment.id } });
    expect(earning?.appointmentId).toBe(newId);

    const cancel = await api()
      .post(`/api/v1/appointments/${newId}/cancel`)
      .set(authHeader(tokenFor({ id: user.id, role: 'PATIENT' }, patient.id)))
      .send({ reason: 'after reschedule' });
    expect(cancel.status).toBe(200);
    const refund = await prisma.refund.findFirst({ where: { paymentId: payment.id } });
    expect(refund).not.toBeNull();
    expect(refund?.appointmentId).toBe(newId);
    expect(refund?.amount).toBe(50000);
  });

  it('expired hold with a captured payment is auto-refunded', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const { user, patient } = await createPatient();
    const date = nextWeekday('MONDAY');
    const create = await book(doctor.id, patient.id, user.id, date);
    const { paymentId, orderId } = create.body.data;

    await prisma.appointmentHold.updateMany({
      where: { doctorId: doctor.id },
      data: { holdExpiresAt: new Date(Date.now() - 1000) },
    });

    const verified = await confirm(patient.id, user.id, paymentId, orderId);
    expect(verified.status).toBe(409);
    expect(verified.body.code).toBe('SLOT_UNAVAILABLE');

    const payment = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } });
    expect(payment.status).toBe('REFUND_PENDING');
    const refund = await prisma.refund.findFirst({ where: { paymentId } });
    expect(refund?.amount).toBe(50000);
    expect(refund?.appointmentId).toBeNull();
    expect(await prisma.appointment.count({ where: { patientId: patient.id } })).toBe(0);
  });

  it('payment.failed webhook never downgrades a SUCCESS payment', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const { user, patient } = await createPatient();
    const date = nextWeekday('MONDAY');
    const { payment, orderId } = await confirmedBooking(doctor.id, patient.id, user.id, date);

    const raw = JSON.stringify({
      event_id: `evt_failed_${payment.id}`,
      event: 'payment.failed',
      order_id: orderId,
      transaction_id: 'txn_failed',
    });
    const res = await api()
      .post('/api/v1/payments/webhook')
      .set('Content-Type', 'application/octet-stream')
      .set('x-gateway-signature', webhookSign(raw))
      .send(Buffer.from(raw));
    expect(res.status).toBe(200);

    const after = await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
    expect(after.status).toBe('SUCCESS');
    expect(
      await prisma.notification.count({ where: { userId: user.id, type: 'PAYMENT_FAILED' } }),
    ).toBe(0);
  });

  it('coupon exhaustion at confirmation auto-refunds the captured payment', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const a = await createPatient();
    const b = await createPatient();
    const date = nextWeekday('MONDAY');
    const code = `EXH${Date.now()}`;
    await prisma.coupon.create({
      data: {
        code,
        discountType: 'FLAT',
        discountValue: 10000,
        startAt: new Date(Date.now() - 60_000),
        expiresAt: new Date(Date.now() + 86_400_000),
        usageLimit: 1,
        perUserLimit: 1,
      },
    });

    const bookingA = await book(doctor.id, a.patient.id, a.user.id, date, '09:00', code);
    expect(bookingA.status).toBe(201);
    const bookingB = await book(doctor.id, b.patient.id, b.user.id, date, '10:00', code);
    expect(bookingB.status).toBe(201);
    expect(bookingB.body.data.payable).toBe(40000);

    const verifyA = await confirm(
      a.patient.id,
      a.user.id,
      bookingA.body.data.paymentId,
      bookingA.body.data.orderId,
    );
    expect(verifyA.status).toBe(200);

    const verifyB = await confirm(
      b.patient.id,
      b.user.id,
      bookingB.body.data.paymentId,
      bookingB.body.data.orderId,
    );
    expect(verifyB.status).toBe(400);
    expect(verifyB.body.code).toBe('COUPON_EXHAUSTED');

    const paymentB = await prisma.payment.findUniqueOrThrow({
      where: { id: bookingB.body.data.paymentId },
    });
    expect(paymentB.status).toBe('REFUND_PENDING');
    const refundB = await prisma.refund.findFirst({ where: { paymentId: paymentB.id } });
    expect(refundB?.amount).toBe(40000);
    expect(await prisma.appointment.count({ where: { patientId: b.patient.id } })).toBe(0);
  });
});

describe('AUDIT REGRESSIONS — cancellation policy', () => {
  beforeEach(resetDb);

  it('patient can cancel under 12h before start (0% refund)', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const { user, patient } = await createPatient();
    const date = nextWeekday('MONDAY');
    const { appointment } = await confirmedBooking(doctor.id, patient.id, user.id, date);

    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date(Date.now() + 2 * 3600_000));
    const part = (type: string) => parts.find((p) => p.type === type)!.value;
    const localDate = `${part('year')}-${part('month')}-${part('day')}`;
    const localTime = `${part('hour')}:${part('minute')}`;

    await prisma.appointment.update({
      where: { id: appointment.id },
      data: { appointmentDate: new Date(`${localDate}T00:00:00Z`), startTime: localTime },
    });

    const res = await api()
      .post(`/api/v1/appointments/${appointment.id}/cancel`)
      .set(authHeader(tokenFor({ id: user.id, role: 'PATIENT' }, patient.id)))
      .send({ reason: 'late cancel' });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('CANCELLED_BY_PATIENT');
    expect(await prisma.refund.count({ where: { appointmentId: appointment.id } })).toBe(0);
  });

  it('doctor cancellation refunds in full regardless of timing', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const { user, patient } = await createPatient();
    const date = nextWeekday('MONDAY');
    const { appointment } = await confirmedBooking(doctor.id, patient.id, user.id, date);

    await prisma.appointment.update({
      where: { id: appointment.id },
      data: { appointmentDate: new Date(new Date().toISOString().slice(0, 10)), startTime: '00:00' },
    });

    const res = await api()
      .post(`/api/v1/appointments/${appointment.id}/cancel`)
      .set(authHeader(tokenFor({ id: doctor.userId, role: 'DOCTOR' }, doctor.id)))
      .send({ reason: 'doctor unavailable' });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('CANCELLED_BY_DOCTOR');
    const refund = await prisma.refund.findFirst({ where: { appointmentId: appointment.id } });
    expect(refund?.amount).toBe(50000);
  });
});

describe('AUDIT REGRESSIONS — auth & patients', () => {
  beforeEach(resetDb);

  it('registration allows a shared phone and normalizes email/name input', async () => {
    const phone = '9876543210';
    const firstEmail = uniq('sharedphone1');
    const secondEmail = uniq('sharedphone2');
    const password = 'Password123!';

    const first = await api()
      .post('/api/v1/auth/register/patient')
      .send({ fullName: 'A', email: `  ${firstEmail.toUpperCase()}  `, password, phone });
    expect(first.status).toBe(201);

    const second = await api()
      .post('/api/v1/auth/register/patient')
      .send({ fullName: 'Second Patient', email: secondEmail, password, phone });
    expect(second.status).toBe(201);

    const stored = await prisma.user.findUniqueOrThrow({ where: { email: secondEmail } });
    expect(stored.phone).toBe(phone);
    const firstUser = await prisma.user.findUniqueOrThrow({ where: { email: firstEmail } });
    expect(firstUser.emailVerified).toBe(false);
  });

  it('duplicate email returns a clear validation message case-insensitively', async () => {
    const email = uniq('duplicate');
    const reg = await api()
      .post('/api/v1/auth/register/patient')
      .send({ fullName: 'First Patient', email, password: 'Password123!' });
    expect(reg.status).toBe(201);

    const dup = await api()
      .post('/api/v1/auth/register/patient')
      .send({ fullName: 'Second Patient', email: email.toUpperCase(), password: 'Password123!' });
    expect(dup.status).toBe(422);
    expect(dup.body.message).toMatch(/already exists/i);
    expect(dup.body.errors[0].path).toEqual(['email']);
  });

  it('pending accounts cannot log in and verification tokens are not stored in notifications', async () => {
    const email = uniq('pending');
    const reg = await api()
      .post('/api/v1/auth/register/patient')
      .send({ fullName: 'Pending Patient', email, password: 'Password123!' });
    expect(reg.status).toBe(201);

    const login = await api()
      .post('/api/v1/auth/login')
      .send({ email, password: 'Password123!' });
    expect(login.status).toBe(403);
    expect(login.body.code).toBe('ACCOUNT_NOT_VERIFIED');

    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(await prisma.emailVerificationToken.count({ where: { userId: user.id } })).toBe(1);
    const notif = await prisma.notification.findFirst({
      where: { userId: user.id, type: 'EMAIL_VERIFICATION' },
    });
    expect(notif).not.toBeNull();
    expect((notif?.data as Record<string, unknown> | null)?.token).toBeUndefined();
  });

  it('suspended users cannot verify their email', async () => {
    const { user } = await createPatient({ status: 'SUSPENDED' });
    await prisma.user.update({ where: { id: user.id }, data: { emailVerified: false } });
    const raw = `verify_${user.id}`;
    await prisma.emailVerificationToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(raw),
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    const res = await api().post('/api/v1/auth/verify-email').send({ token: raw });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('ACCOUNT_SUSPENDED');
    const after = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(after.status).toBe('SUSPENDED');
    expect(after.emailVerified).toBe(false);
  });

  it('patients cannot upload clinical medical record types', async () => {
    const { user, patient } = await createPatient();
    const res = await api()
      .post('/api/v1/medical-records')
      .set(authHeader(tokenFor({ id: user.id, role: 'PATIENT' }, patient.id)))
      .field('type', 'CONSULTATION')
      .field('title', 'Fake consultation');
    expect(res.status).toBe(422);
  });

  it('review update validates the rating', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const { user, patient } = await createPatient();
    const date = nextWeekday('MONDAY');
    const appt = await prisma.appointment.create({
      data: {
        patientId: patient.id,
        doctorId: doctor.id,
        appointmentDate: new Date(date),
        startTime: '11:00',
        endTime: '11:20',
        consultationType: 'IN_PERSON',
        status: 'COMPLETED',
        fee: 50000,
        payableAmount: 50000,
        currency: 'INR',
      },
    });
    const review = await prisma.review.create({
      data: { appointmentId: appt.id, patientId: patient.id, doctorId: doctor.id, rating: 4 },
    });
    const token = tokenFor({ id: user.id, role: 'PATIENT' }, patient.id);
    const bad = await api()
      .patch(`/api/v1/reviews/${review.id}`)
      .set(authHeader(token))
      .send({ rating: 6 });
    expect(bad.status).toBe(422);
    const good = await api()
      .patch(`/api/v1/reviews/${review.id}`)
      .set(authHeader(token))
      .send({ rating: 5, comment: 'Great' });
    expect(good.status).toBe(200);
    expect(good.body.data.rating).toBe(5);
  });
});

describe('AUDIT REGRESSIONS — listings, dashboard & search', () => {
  beforeEach(resetDb);

  it('patients/doctors can list payments and fetch a scoped receipt', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const a = await createPatient();
    const b = await createPatient();
    const date = nextWeekday('MONDAY');
    const { payment } = await confirmedBooking(doctor.id, a.patient.id, a.user.id, date);

    const list = await api()
      .get('/api/v1/payments')
      .set(authHeader(tokenFor({ id: a.user.id, role: 'PATIENT' }, a.patient.id)));
    expect(list.status).toBe(200);
    expect(list.body.pagination.total).toBe(1);
    expect(list.body.data[0].gatewayPayload).toBeUndefined();

    const receipt = await api()
      .get(`/api/v1/payments/${payment.id}/receipt`)
      .set(authHeader(tokenFor({ id: a.user.id, role: 'PATIENT' }, a.patient.id)));
    expect(receipt.status).toBe(200);
    expect(receipt.body.data.receiptNumber).toBe(`RCPT-${payment.id}`);
    expect(receipt.body.data.amount).toBe(50000);

    const other = await api()
      .get(`/api/v1/payments/${payment.id}/receipt`)
      .set(authHeader(tokenFor({ id: b.user.id, role: 'PATIENT' }, b.patient.id)));
    expect(other.status).toBe(403);

    const doctorList = await api()
      .get('/api/v1/payments')
      .set(authHeader(tokenFor({ id: doctor.userId, role: 'DOCTOR' }, doctor.id)));
    expect(doctorList.status).toBe(200);
    expect(doctorList.body.pagination.total).toBe(1);
  });

  it('patient dashboard includes recommended doctors and recent health records', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const { user, patient } = await createPatient();
    const date = nextWeekday('MONDAY');
    const { appointment } = await confirmedBooking(doctor.id, patient.id, user.id, date);

    await prisma.medicalRecord.create({
      data: { patientId: patient.id, type: 'LAB_REPORT', title: 'Blood work' },
    });
    await prisma.prescription.create({
      data: {
        appointmentId: appointment.id,
        doctorId: doctor.id,
        patientId: patient.id,
        isPublished: true,
        items: { create: [{ medicineName: 'Paracetamol' }] },
      },
    });

    const res = await api()
      .get('/api/v1/patients/me/dashboard')
      .set(authHeader(tokenFor({ id: user.id, role: 'PATIENT' }, patient.id)));
    expect(res.status).toBe(200);
    expect(res.body.data.upcomingAppointment?.id).toBe(appointment.id);
    expect(res.body.data.recommendedDoctors.map((d: { id: string }) => d.id)).toContain(doctor.id);
    expect(res.body.data.recentMedicalRecords).toHaveLength(1);
    expect(res.body.data.recentPrescriptions).toHaveLength(1);
  });

  it('availableOnly search paginates after filtering and rejects invalid calendar dates', async () => {
    const d1 = await createVerifiedDoctor('MONDAY');
    const d2 = await createVerifiedDoctor('MONDAY');
    const date = nextWeekday('MONDAY');
    await prisma.doctorLeave.create({
      data: {
        doctorId: d2.doctor.id,
        leaveStart: new Date(`${date}T00:00:00Z`),
        leaveEnd: new Date(`${date}T23:59:59Z`),
        status: 'APPROVED',
      },
    });

    const res = await api().get(
      `/api/v1/doctors?availableOnly=true&date=${date}&limit=1&page=1`,
    );
    expect(res.status).toBe(200);
    expect(res.body.pagination.total).toBe(1);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].id).toBe(d1.doctor.id);

    const badDate = await api().get('/api/v1/doctors?date=2026-02-31');
    expect(badDate.status).toBe(422);
  });

  it('maintenance mode still allows admins and payment webhooks', async () => {
    const { user: admin } = await createAdmin(['dashboard.read']);
    await setSetting('maintenance_mode', true, admin.id);
    try {
      const adminRes = await api()
        .get('/api/v1/admin/dashboard')
        .set(authHeader(tokenFor({ id: admin.id, role: 'ADMIN' })));
      expect(adminRes.status).toBe(200);

      const raw = JSON.stringify({ event_id: 'evt_maint', event: 'payment.failed', order_id: 'none' });
      const webhook = await api()
        .post('/api/v1/payments/webhook')
        .set('Content-Type', 'application/octet-stream')
        .set('x-gateway-signature', webhookSign(raw))
        .send(Buffer.from(raw));
      expect(webhook.status).toBe(200);

      const { user: patientUser, patient } = await createPatient();
      const blocked = await api()
        .patch('/api/v1/users/me')
        .set(authHeader(tokenFor({ id: patientUser.id, role: 'PATIENT' }, patient.id)))
        .send({ phone: '9876543210' });
      expect(blocked.status).toBe(503);
      expect(blocked.body.code).toBe('MAINTENANCE_MODE');
    } finally {
      await setSetting('maintenance_mode', false, admin.id);
    }
  });
});
