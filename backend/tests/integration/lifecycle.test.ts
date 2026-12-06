import { describe, it, expect, beforeEach } from 'vitest';
import crypto from 'crypto';
import { api, tokenFor, authHeader } from '../helpers/app';
import { resetDb, createPatient, createVerifiedDoctor, nextWeekday } from '../helpers/db';
import { prisma } from '../../src/config/prisma';

// §38.2 — CANCELLATION + RESCHEDULE checklists (doc §99)

const sign = (orderId: string, txnId: string) =>
  crypto.createHmac('sha256', 'test_webhook_secret').update(`${orderId}.${txnId}`).digest('hex');

// Book + confirm, returning the CONFIRMED appointment + its payment.
async function confirmedBooking(doctorId: string, patientProfileId: string, patientUserId: string, date: string, startTime = '09:00') {
  const create = await api()
    .post('/api/v1/appointments')
    .set(authHeader(tokenFor({ id: patientUserId, role: 'PATIENT' }, patientProfileId)))
    .send({ doctorId, appointmentDate: date, startTime, consultationType: 'IN_PERSON' });
  const { paymentId, orderId } = create.body.data;
  const txnId = `txn_${Date.now()}`;
  await api()
    .post('/api/v1/payments/verify')
    .set(authHeader(tokenFor({ id: patientUserId, role: 'PATIENT' }, patientProfileId)))
    .send({ paymentId, txnId, signature: sign(orderId, txnId) });
  const appt = await prisma.appointment.findFirst({
    where: { doctorId, startTime },
    orderBy: { createdAt: 'desc' },
  });
  return { appointment: appt!, token: tokenFor({ id: patientUserId, role: 'PATIENT' }, patientProfileId) };
}

describe('CANCELLATION (§38.2)', () => {
  beforeEach(resetDb);

  it('valid cancellation succeeds and frees the slot', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const { user, patient } = await createPatient();
    const date = nextWeekday('MONDAY');
    const { appointment, token } = await confirmedBooking(doctor.id, patient.id, user.id, date);

    const res = await api()
      .post(`/api/v1/appointments/${appointment.id}/cancel`)
      .set(authHeader(token))
      .send({ reason: 'changed plans' });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('CANCELLED_BY_PATIENT');

    // Slot freed: partial unique index excludes cancelled rows -> bookable again.
    const slots = await api().get(`/api/v1/doctors/${doctor.id}/availability?date=${date}&consultationType=IN_PERSON`);
    expect(slots.body.data.slots).toContain('09:00');
  });

  it('refund amount matches policy (>=24h -> 100%)', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const { user, patient } = await createPatient();
    const date = nextWeekday('MONDAY'); // always >= 24h out
    const { appointment, token } = await confirmedBooking(doctor.id, patient.id, user.id, date);

    await api().post(`/api/v1/appointments/${appointment.id}/cancel`).set(authHeader(token)).send({ reason: 'refund test' });

    const refund = await prisma.refund.findFirst({ where: { appointmentId: appointment.id } });
    expect(refund).not.toBeNull();
    expect(refund?.amount).toBe(50000); // 100% refund policy hours24:100
  });

  it('duplicate refund prevented (idempotency key)', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const { user, patient } = await createPatient();
    const date = nextWeekday('MONDAY');
    const { appointment, token } = await confirmedBooking(doctor.id, patient.id, user.id, date);

    await api().post(`/api/v1/appointments/${appointment.id}/cancel`).set(authHeader(token)).send({ reason: 'r1' });

    // Re-cancelling is rejected by the state machine (already cancelled), so a
    // second refund cannot be triggered for the same appointment.
    const again = await api().post(`/api/v1/appointments/${appointment.id}/cancel`).set(authHeader(token)).send({ reason: 'r2' });
    expect(again.status).toBe(409);
    const refunds = await prisma.refund.count({ where: { appointmentId: appointment.id } });
    expect(refunds).toBe(1);
  });

  it('invalid state transition rejected', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const { user, patient } = await createPatient();
    const date = nextWeekday('MONDAY');
    const { appointment } = await confirmedBooking(doctor.id, patient.id, user.id, date);

    // Mark COMPLETED, then try to cancel -> transition invalid.
    await prisma.appointment.update({ where: { id: appointment.id }, data: { status: 'COMPLETED' } });
    const token = tokenFor({ id: user.id, role: 'PATIENT' }, patient.id);
    const res = await api().post(`/api/v1/appointments/${appointment.id}/cancel`).set(authHeader(token)).send({ reason: 'x' });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('INVALID_STATUS_TRANSITION');
  });

  it('notifications dispatched on confirmation', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const { user, patient } = await createPatient();
    const date = nextWeekday('MONDAY');
    await confirmedBooking(doctor.id, patient.id, user.id, date);

    const notif = await prisma.notification.findFirst({ where: { userId: user.id, type: 'APPOINTMENT_CONFIRMED' } });
    expect(notif).not.toBeNull();
  });
});

describe('RESCHEDULE (§38.2)', () => {
  beforeEach(resetDb);

  it('new slot reserved before old released; old slot freed after', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const { user, patient } = await createPatient();
    const date = nextWeekday('MONDAY');
    const { appointment, token } = await confirmedBooking(doctor.id, patient.id, user.id, date);

    // Reschedule to 10:00 same day.
    const res = await api()
      .post(`/api/v1/appointments/${appointment.id}/reschedule`)
      .set(authHeader(token))
      .send({ appointmentDate: date, startTime: '10:00' });
    expect(res.status).toBe(201);
    const newId = res.body.data.id;

    // Old -> RESCHEDULED; new -> CONFIRMED.
    const old = await prisma.appointment.findUnique({ where: { id: appointment.id } });
    const now = await prisma.appointment.findUnique({ where: { id: newId } });
    expect(old?.status).toBe('RESCHEDULED');
    expect(now?.status).toBe('CONFIRMED');
    expect(now?.rescheduledFromId).toBe(appointment.id);
    expect(now?.startTime).toBe('10:00');

    // Old slot (09:00) freed; new slot (10:00) taken.
    const slots = await api().get(`/api/v1/doctors/${doctor.id}/availability?date=${date}&consultationType=IN_PERSON`);
    expect(slots.body.data.slots).toContain('09:00');
    expect(slots.body.data.slots).not.toContain('10:00');
  });

  it('failure to reserve new slot keeps old appointment CONFIRMED', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const { user, patient } = await createPatient();
    const date = nextWeekday('MONDAY');
    const { appointment, token } = await confirmedBooking(doctor.id, patient.id, user.id, date);

    // Occupy 10:00 with another patient first.
    const other = await createPatient();
    await confirmedBooking(doctor.id, other.patient.id, other.user.id, date, '10:00');

    // Rescheduling to the taken slot fails; old stays CONFIRMED (reserve-then-release §23.2).
    const res = await api()
      .post(`/api/v1/appointments/${appointment.id}/reschedule`)
      .set(authHeader(token))
      .send({ appointmentDate: date, startTime: '10:00' });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('SLOT_UNAVAILABLE');

    const old = await prisma.appointment.findUnique({ where: { id: appointment.id } });
    expect(old?.status).toBe('CONFIRMED');
  });
});
