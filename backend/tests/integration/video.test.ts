import { describe, it, expect, beforeEach } from 'vitest';
import { api, tokenFor, authHeader } from '../helpers/app';
import { resetDb, createPatient, createVerifiedDoctor, nextWeekday } from '../helpers/db';
import { prisma } from '../../src/config/prisma';

async function confirmedVideoAppointment() {
  const { doctor } = await createVerifiedDoctor('MONDAY');
  const { user, patient } = await createPatient();
  const appointmentDate = nextWeekday('MONDAY');

  const appointment = await prisma.appointment.create({
    data: {
      patientId: patient.id,
      doctorId: doctor.id,
      appointmentDate: new Date(appointmentDate),
      startTime: '09:00',
      endTime: '09:20',
      consultationType: 'VIDEO',
      status: 'CONFIRMED',
      fee: 50000,
      payableAmount: 50000,
    },
  });

  return {
    doctor,
    user,
    patient,
    appointment,
    doctorToken: tokenFor({ id: doctor.userId, role: 'DOCTOR' }, doctor.id),
    patientToken: tokenFor({ id: user.id, role: 'PATIENT' }, patient.id),
  };
}

describe('VIDEO CONSULTATION (24.1)', () => {
  beforeEach(resetDb);

  it('doctor creates a provider-backed meeting and it is persisted', async () => {
    const { appointment, doctorToken } = await confirmedVideoAppointment();

    const res = await api()
      .post(`/api/v1/appointments/${appointment.id}/session`)
      .set(authHeader(doctorToken));

    expect(res.status).toBe(200);
    expect(res.body.data.provider).toBe('jitsi');
    expect(res.body.data.roomName).toBe(`doctor-appt-${appointment.id}`);
    expect(res.body.data.meetingUrl).toBe(
      `https://meet.jit.si/doctor-appt-${appointment.id}`,
    );

    const stored = await prisma.appointment.findUnique({ where: { id: appointment.id } });
    expect(stored?.meetingUrl).toBe(res.body.data.meetingUrl);
  });

  it('session creation is idempotent', async () => {
    const { appointment, doctorToken } = await confirmedVideoAppointment();

    const first = await api()
      .post(`/api/v1/appointments/${appointment.id}/session`)
      .set(authHeader(doctorToken));
    const second = await api()
      .post(`/api/v1/appointments/${appointment.id}/session`)
      .set(authHeader(doctorToken));

    expect(second.status).toBe(200);
    expect(second.body.data.meetingUrl).toBe(first.body.data.meetingUrl);
  });

  it('rejects session creation for non-video appointments', async () => {
    const { patient, doctor } = await confirmedVideoAppointment();
    const appointment = await prisma.appointment.create({
      data: {
        patientId: patient.id,
        doctorId: doctor.id,
        appointmentDate: new Date(nextWeekday('MONDAY')),
        startTime: '10:00',
        endTime: '10:20',
        consultationType: 'IN_PERSON',
        status: 'CONFIRMED',
        fee: 50000,
        payableAmount: 50000,
      },
    });

    const res = await api()
      .post(`/api/v1/appointments/${appointment.id}/session`)
      .set(authHeader(tokenFor({ id: doctor.userId, role: 'DOCTOR' }, doctor.id)));

    expect(res.status).toBe(422);
    expect(res.body.code).toBe('NOT_VIDEO_APPOINTMENT');
  });

  it('completion can auto-create a consultation medical record', async () => {
    const { appointment, doctorToken } = await confirmedVideoAppointment();
    await prisma.systemSetting.create({
      data: { key: 'auto_create_medical_record', value: true },
    });

    const res = await api()
      .post(`/api/v1/appointments/${appointment.id}/complete`)
      .set(authHeader(doctorToken))
      .send({ notes: 'Follow up in a week' });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('COMPLETED');

    const record = await prisma.medicalRecord.findFirst({
      where: { appointmentId: appointment.id },
    });
    expect(record?.type).toBe('CONSULTATION');
    expect(record?.notes).toBe('Follow up in a week');
  });

  it('join enforces the access window', async () => {
    const { appointment, doctorToken } = await confirmedVideoAppointment();

    await api()
      .post(`/api/v1/appointments/${appointment.id}/session`)
      .set(authHeader(doctorToken));

    const res = await api()
      .get(`/api/v1/appointments/${appointment.id}/join`)
      .set(authHeader(doctorToken));

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('JOIN_WINDOW_CLOSED');
  });
});
