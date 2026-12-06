import { describe, it, expect, beforeEach } from 'vitest';
import crypto from 'crypto';
import { api, tokenFor, authHeader } from '../helpers/app';
import {
  resetDb,
  createPatient,
  createVerifiedDoctor,
  createAdmin,
  nextWeekday,
} from '../helpers/db';
import { prisma } from '../../src/config/prisma';

// §53 — Multiple clinics / locations (Phase 2)

const sign = (orderId: string, txnId: string) =>
  crypto.createHmac('sha256', 'test_webhook_secret').update(`${orderId}.${txnId}`).digest('hex');

async function createClinic(adminId: string) {
  const res = await api()
    .post('/api/v1/admin/clinics')
    .set(authHeader(tokenFor({ id: adminId, role: 'ADMIN' })))
    .send({ name: 'Downtown Clinic', city: 'Mumbai', timezone: 'Asia/Kolkata' });
  expect(res.status).toBe(201);
  return res.body.data;
}

describe('CLINICS (§53)', () => {
  beforeEach(resetDb);

  it('admin can create a clinic and it appears publicly', async () => {
    const { user: admin } = await createAdmin(['clinics.read', 'clinics.write']);

    const clinic = await createClinic(admin.id);
    expect(clinic.name).toBe('Downtown Clinic');

    const list = await api().get('/api/v1/clinics');
    expect(list.status).toBe(200);
    expect(list.body.data.map((c: { id: string }) => c.id)).toContain(clinic.id);
  });

  it('clinic schedule drives availability and clinic booking', async () => {
    const { user: admin } = await createAdmin(['clinics.read', 'clinics.write']);
    const clinic = await createClinic(admin.id);
    const { doctor, user: doctorUser } = await createVerifiedDoctor('MONDAY');

    // Assign doctor to the clinic (admin-managed).
    const assign = await api()
      .post(`/api/v1/admin/clinics/${clinic.id}/doctors`)
      .set(authHeader(tokenFor({ id: admin.id, role: 'ADMIN' })))
      .send({ doctorId: doctor.id });
    expect(assign.status).toBe(201);

    // Doctor defines a clinic-specific window (14:00–16:00), distinct from the
    // legacy 09:00–12:00 DoctorAvailability created by the fixture.
    const schedule = await api()
      .post('/api/v1/doctors/me/clinic-schedules')
      .set(authHeader(tokenFor({ id: doctorUser.id, role: 'DOCTOR' }, doctor.id)))
      .send({
        clinicId: clinic.id,
        dayOfWeek: 'MONDAY',
        startTime: '14:00',
        endTime: '16:00',
        slotDuration: 20,
      });
    expect(schedule.status).toBe(201);

    const date = nextWeekday('MONDAY');

    // Clinic-aware availability uses ClinicSchedule, not DoctorAvailability.
    const slots = await api().get(
      `/api/v1/doctors/${doctor.id}/availability?date=${date}&consultationType=IN_PERSON&clinicId=${clinic.id}`,
    );
    expect(slots.status).toBe(200);
    expect(slots.body.data.slots).toContain('14:00');
    expect(slots.body.data.slots).not.toContain('09:00');

    // Book against the clinic.
    const { user, patient } = await createPatient();
    const created = await api()
      .post('/api/v1/appointments')
      .set(authHeader(tokenFor({ id: user.id, role: 'PATIENT' }, patient.id)))
      .send({
        doctorId: doctor.id,
        clinicId: clinic.id,
        appointmentDate: date,
        startTime: '14:00',
        consultationType: 'IN_PERSON',
      });
    expect(created.status).toBe(201);
    const { paymentId, orderId } = created.body.data;

    const hold = await prisma.appointmentHold.findUnique({
      where: { id: orderId.replace('ord_', '') },
    });
    expect(hold?.clinicId).toBe(clinic.id);

    // Confirm payment -> appointment carries the clinic.
    const txnId = `txn_${Date.now()}`;
    const verified = await api()
      .post('/api/v1/payments/verify')
      .set(authHeader(tokenFor({ id: user.id, role: 'PATIENT' }, patient.id)))
      .send({ paymentId, txnId, signature: sign(orderId, txnId) });
    expect(verified.status).toBe(200);

    const appointment = await prisma.appointment.findUnique({
      where: { id: verified.body.data.appointmentId },
    });
    expect(appointment?.status).toBe('CONFIRMED');
    expect(appointment?.clinicId).toBe(clinic.id);
  });

  it('rejects clinic availability for an unassigned doctor', async () => {
    const { user: admin } = await createAdmin(['clinics.read', 'clinics.write']);
    const clinic = await createClinic(admin.id);
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const date = nextWeekday('MONDAY');

    const res = await api().get(
      `/api/v1/doctors/${doctor.id}/availability?date=${date}&consultationType=IN_PERSON&clinicId=${clinic.id}`,
    );
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('CLINIC_NOT_ASSIGNED');
  });
});
