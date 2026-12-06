import { describe, it, expect, beforeEach } from 'vitest';
import crypto from 'crypto';
import { api, tokenFor, authHeader } from '../helpers/app';
import {
  resetDb,
  createPatient,
  createVerifiedDoctor,
  nextWeekday,
  uniq,
} from '../helpers/db';
import { prisma } from '../../src/config/prisma';

// Phase 5 patient-facing contract: published prescriptions, appointment detail
// context, notifications read flow.

const sign = (orderId: string, txnId: string) =>
  crypto.createHmac('sha256', 'test_webhook_secret').update(`${orderId}.${txnId}`).digest('hex');

async function confirmedAppointment(
  doctorId: string,
  patientProfileId: string,
  patientUserId: string,
  date: string,
) {
  const token = tokenFor({ id: patientUserId, role: 'PATIENT' }, patientProfileId);
  const create = await api()
    .post('/api/v1/appointments')
    .set(authHeader(token))
    .send({ doctorId, appointmentDate: date, startTime: '09:00', consultationType: 'IN_PERSON' });
  if (create.status !== 201) throw new Error(`booking failed: ${JSON.stringify(create.body)}`);
  const { paymentId, orderId } = create.body.data;
  const txnId = `txn_${Date.now()}`;
  const verify = await api()
    .post('/api/v1/payments/verify')
    .set(authHeader(token))
    .send({ paymentId, txnId, signature: sign(orderId, txnId) });
  if (verify.status !== 200) throw new Error(`verify failed: ${JSON.stringify(verify.body)}`);
  const appointment = await prisma.appointment.findFirst({
    where: { doctorId, startTime: '09:00' },
    orderBy: { createdAt: 'desc' },
  });
  if (!appointment) throw new Error('appointment missing');
  return { appointment, token };
}

describe('PATIENT HEALTH MODULES (phase 5)', () => {
  beforeEach(resetDb);

  it('hides unpublished prescriptions from the patient (list + detail)', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const { user, patient } = await createPatient();
    const date = nextWeekday('MONDAY');
    const { appointment } = await confirmedAppointment(doctor.id, patient.id, user.id, date);

    const published = await prisma.prescription.create({
      data: {
        appointmentId: appointment.id,
        doctorId: doctor.id,
        patientId: patient.id,
        isPublished: true,
        diagnosis: 'Published diagnosis',
        items: { create: [{ medicineName: 'Paracetamol' }] },
      },
    });
    // A second appointment allows a draft without violating the unique index.
    const draftAppt = await prisma.appointment.create({
      data: {
        patientId: patient.id,
        doctorId: doctor.id,
        appointmentDate: new Date(date),
        startTime: '10:00',
        endTime: '10:20',
        consultationType: 'IN_PERSON',
        status: 'COMPLETED',
        fee: 50000,
        payableAmount: 50000,
      },
    });
    const draft = await prisma.prescription.create({
      data: {
        appointmentId: draftAppt.id,
        doctorId: doctor.id,
        patientId: patient.id,
        isPublished: false,
        diagnosis: 'Draft diagnosis',
        items: { create: [{ medicineName: 'Secret' }] },
      },
    });

    const token = tokenFor({ id: user.id, role: 'PATIENT' }, patient.id);
    const list = await api().get('/api/v1/prescriptions').set(authHeader(token));
    expect(list.status).toBe(200);
    const ids = list.body.data.map((row: { id: string }) => row.id);
    expect(ids).toContain(published.id);
    expect(ids).not.toContain(draft.id);

    const detail = await api().get(`/api/v1/prescriptions/${draft.id}`).set(authHeader(token));
    expect(detail.status).toBe(404);
  });

  it('appointment detail carries payment context for the patient actions', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const { user, patient } = await createPatient();
    const date = nextWeekday('MONDAY');
    const { appointment } = await confirmedAppointment(doctor.id, patient.id, user.id, date);
    const token = tokenFor({ id: user.id, role: 'PATIENT' }, patient.id);

    const res = await api().get(`/api/v1/appointments/${appointment.id}`).set(authHeader(token));
    expect(res.status).toBe(200);
    expect(res.body.data.payment?.id).toBeTruthy();
    expect(res.body.data.payment?.status).toBe('SUCCESS');
    expect(Array.isArray(res.body.data.refunds)).toBe(true);
    expect(res.body.data.doctor?.fullName).toBeTruthy();

    // Ownership still enforced: another patient gets a 403.
    const other = await createPatient();
    const forbidden = await api()
      .get(`/api/v1/appointments/${appointment.id}`)
      .set(authHeader(tokenFor({ id: other.user.id, role: 'PATIENT' }, other.patient.id)));
    expect(forbidden.status).toBe(403);
  });

  it('notifications list, mark one read and mark all read', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const { user, patient } = await createPatient();
    const date = nextWeekday('MONDAY');
    const { token } = await confirmedAppointment(doctor.id, patient.id, user.id, date);
    void doctor;

    const list = await api().get('/api/v1/notifications').set(authHeader(token));
    expect(list.status).toBe(200);
    expect(list.body.pagination.total).toBeGreaterThan(0);

    const first = list.body.data[0];
    const marked = await api()
      .patch(`/api/v1/notifications/${first.id}/read`)
      .set(authHeader(token));
    expect(marked.status).toBe(200);
    expect(marked.body.data.readAt).toBeTruthy();

    const all = await api().patch('/api/v1/notifications/read-all').set(authHeader(token));
    expect(all.status).toBe(200);
    expect(all.body.data.count).toBeGreaterThanOrEqual(0);

    const unread = await api()
      .get('/api/v1/notifications?unread=true')
      .set(authHeader(token));
    expect(unread.body.pagination.total).toBe(0);
  });
});
