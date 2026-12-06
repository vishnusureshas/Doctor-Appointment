import { describe, it, expect, beforeEach } from 'vitest';
import crypto from 'crypto';
import { api, tokenFor, authHeader } from '../helpers/app';
import { resetDb, createPatient, createVerifiedDoctor, nextWeekday } from '../helpers/db';
import { prisma } from '../../src/config/prisma';

// §38.2 — BOOKING checklist (doc §99)

const sign = (orderId: string, txnId: string) =>
  crypto.createHmac('sha256', 'test_webhook_secret').update(`${orderId}.${txnId}`).digest('hex');

async function book(doctorId: string, patientProfileId: string, patientUserId: string, startTime: string, date: string) {
  const res = await api()
    .post('/api/v1/appointments')
    .set(authHeader(tokenFor({ id: patientUserId, role: 'PATIENT' }, patientProfileId)))
    .send({ doctorId, appointmentDate: date, startTime, consultationType: 'IN_PERSON' });
  return res;
}

async function confirm(paymentId: string, orderId: string, token: string, profileId: string) {
  const txnId = `txn_${Date.now()}`;
  return api()
    .post('/api/v1/payments/verify')
    .set(authHeader(tokenFor({ id: token, role: 'PATIENT' }, profileId)))
    .send({ paymentId, txnId, signature: sign(orderId, txnId) });
}

describe('BOOKING (§38.2)', () => {
  beforeEach(resetDb);

  it('valid slot books successfully (hold -> payment -> CONFIRMED)', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const { user, patient } = await createPatient();
    const date = nextWeekday('MONDAY');

    const create = await book(doctor.id, patient.id, user.id, '09:00', date);
    expect(create.status).toBe(201);
    const { paymentId, orderId, payable } = create.body.data;
    expect(payable).toBe(50000);

    const verified = await confirm(paymentId, orderId, user.id, patient.id);
    expect(verified.status).toBe(200);
    const appointmentId = verified.body.data.appointmentId;

    const appt = await prisma.appointment.findUnique({ where: { id: appointmentId } });
    expect(appt?.status).toBe('CONFIRMED');
    expect(appt?.startTime).toBe('09:00');

    // Payment + earning recorded (§20.3).
    const payment = await prisma.payment.findUnique({ where: { orderId } });
    expect(payment?.status).toBe('SUCCESS');
    const earning = await prisma.doctorEarning.findFirst({ where: { doctorId: doctor.id } });
    expect(earning?.doctorAmount).toBe(45000); // 50000 - 10% platform fee
  });

  it('already-booked slot returns 409 SLOT_UNAVAILABLE', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const { user, patient } = await createPatient();
    const date = nextWeekday('MONDAY');

    const first = await book(doctor.id, patient.id, user.id, '09:00', date);
    expect(first.status).toBe(201); // hold reserves the slot

    const second = await book(doctor.id, patient.id, user.id, '09:00', date);
    expect(second.status).toBe(409);
    expect(second.body.code).toBe('SLOT_UNAVAILABLE');
  });

  it('two concurrent confirmations -> exactly one appointment (partial unique index)', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const { user, patient } = await createPatient();
    const date = nextWeekday('MONDAY');

    const create = await book(doctor.id, patient.id, user.id, '09:00', date);
    const { paymentId, orderId } = create.body.data;
    const txnId = `txn_${Date.now()}`;
    const sig = sign(orderId, txnId);

    // Fire the same confirmation twice concurrently; the DB-level unique
    // index uniq_active_booking (§10.2) is the final authority.
    const token = tokenFor({ id: user.id, role: 'PATIENT' }, patient.id);
    const [a, b] = await Promise.all([
      api().post('/api/v1/payments/verify').set(authHeader(token)).send({ paymentId, txnId, signature: sig }),
      api().post('/api/v1/payments/verify').set(authHeader(token)).send({ paymentId, txnId, signature: sig }),
    ]);

    // Idempotency: both may succeed, but only ONE appointment row exists.
    expect([a.status, b.status].every((s) => s === 200 || s === 409)).toBe(true);
    const count = await prisma.appointment.count({ where: { doctorId: doctor.id, startTime: '09:00' } });
    expect(count).toBe(1);
  });

  it('leave prevents booking', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const { user, patient } = await createPatient();
    const date = nextWeekday('MONDAY');

    await prisma.doctorLeave.create({
      data: {
        doctorId: doctor.id,
        leaveStart: new Date(`${date}T00:00:00Z`),
        leaveEnd: new Date(`${date}T23:59:59Z`),
        status: 'APPROVED',
      },
    });

    const res = await api().get(`/api/v1/doctors/${doctor.id}/availability?date=${date}&consultationType=IN_PERSON`);
    expect(res.body.data.slots).toEqual([]);

    const create = await book(doctor.id, patient.id, user.id, '09:00', date);
    expect(create.status).toBe(409);
    expect(create.body.code).toBe('SLOT_UNAVAILABLE');
  });

  it('blocked slot prevents booking', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const { user, patient } = await createPatient();
    const date = nextWeekday('MONDAY');

    await prisma.doctorBlockedSlot.create({
      data: { doctorId: doctor.id, blockDate: new Date(date), startTime: '09:00', endTime: '09:20' },
    });

    const res = await api().get(`/api/v1/doctors/${doctor.id}/availability?date=${date}&consultationType=IN_PERSON`);
    expect(res.body.data.slots).not.toContain('09:00');

    const create = await book(doctor.id, patient.id, user.id, '09:00', date);
    expect(create.status).toBe(409);
    expect(create.body.code).toBe('SLOT_UNAVAILABLE');
  });

  it('past date rejected', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const { user, patient } = await createPatient();
    const past = new Date(Date.now() - 3 * 864e5).toISOString().slice(0, 10);

    const res = await book(doctor.id, patient.id, user.id, '09:00', past);
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('INVALID_DATE');
  });

  it('unverified doctor cannot be booked', async () => {
    const { doctor, user: docUser } = await createVerifiedDoctor('MONDAY');
    await prisma.doctor.update({ where: { id: doctor.id }, data: { verificationStatus: 'PENDING' } });
    const { user, patient } = await createPatient();
    const date = nextWeekday('MONDAY');

    const res = await book(doctor.id, patient.id, user.id, '09:00', date);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('DOCTOR_NOT_VERIFIED');
    void docUser;
  });

  it('inactive doctor cannot be booked', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    await prisma.doctor.update({ where: { id: doctor.id }, data: { isActive: false } });
    const { user, patient } = await createPatient();
    const date = nextWeekday('MONDAY');

    const res = await book(doctor.id, patient.id, user.id, '09:00', date);
    // Guide §20.1b step 3 maps inactive -> DOCTOR_NOT_FOUND / FORBIDDEN.
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  it('payment failure leaves appointment unconfirmed + releases hold', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const { user, patient } = await createPatient();
    const date = nextWeekday('MONDAY');

    const create = await book(doctor.id, patient.id, user.id, '09:00', date);
    const { paymentId, orderId } = create.body.data;

    // Bad signature -> payment failed; no appointment created.
    const bad = await api()
      .post('/api/v1/payments/verify')
      .set(authHeader(tokenFor({ id: user.id, role: 'PATIENT' }, patient.id)))
      .send({ paymentId, txnId: 'txn_bad', signature: 'deadbeef' });
    expect(bad.status).toBe(400);

    // Plan §13: a failed attempt can be retried while the hold is active.
    const retry = await api()
      .post('/api/v1/payments/create-order')
      .set(authHeader(tokenFor({ id: user.id, role: 'PATIENT' }, patient.id)))
      .send({ paymentId });
    expect(retry.status).toBe(200);
    expect(retry.body.data.orderId).toBe(orderId);

    const appts = await prisma.appointment.count({ where: { doctorId: doctor.id } });
    expect(appts).toBe(0); // stays unconfirmed

    // Simulate the §20.4 cleanup job: the hold expires, freeing the slot.
    const holdId = orderId.replace('ord_', '');
    await prisma.appointmentHold.update({ where: { id: holdId }, data: { status: 'EXPIRED' } });

    const slots = await api().get(`/api/v1/doctors/${doctor.id}/availability?date=${date}&consultationType=IN_PERSON`);
    expect(slots.body.data.slots).toContain('09:00'); // slot free again
  });
});
