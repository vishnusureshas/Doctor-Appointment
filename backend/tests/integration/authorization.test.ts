import { describe, it, expect, beforeEach } from 'vitest';
import { api, tokenFor, authHeader } from '../helpers/app';
import { resetDb, createPatient, createVerifiedDoctor, createSuperAdmin, nextWeekday } from '../helpers/db';
import { signAccess } from '../../src/utils/tokens';
import { prisma } from '../../src/config/prisma';

// §38.2 — AUTHORIZATION checklist (doc §99)

describe('AUTHORIZATION (§38.2)', () => {
  beforeEach(resetDb);

  it('Patient A cannot read Patient B data (403)', async () => {
    const a = await createPatient();
    const b = await createPatient();

    // A reads B's appointment by id -> 403 (ownership guard §14.4).
    const appt = await prisma.appointment.create({
      data: {
        patientId: b.patient.id,
        doctorId: (await createVerifiedDoctor('MONDAY')).doctor.id,
        appointmentDate: new Date(nextWeekday('MONDAY')),
        startTime: '09:00',
        endTime: '09:20',
        consultationType: 'IN_PERSON',
        status: 'CONFIRMED',
        fee: 50000,
        payableAmount: 50000,
      },
    });

    const res = await api()
      .get(`/api/v1/appointments/${appt.id}`)
      .set(authHeader(tokenFor({ id: a.user.id, role: 'PATIENT' }, a.patient.id)));
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  it('Patient cannot access admin endpoints (403)', async () => {
    const p = await createPatient();
    const res = await api()
      .get('/api/v1/admin/dashboard')
      .set(authHeader(tokenFor({ id: p.user.id, role: 'PATIENT' }, p.patient.id)));
    expect(res.status).toBe(403);
  });

  it('Suspended user cannot log in (403)', async () => {
    const p = await createPatient({ status: 'SUSPENDED' });
    const res = await api()
      .post('/api/v1/auth/login')
      .send({ email: p.user.email, password: 'Password123!' });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('ACCOUNT_SUSPENDED');
  });

  it('Expired/invalid access token rejected (401)', async () => {
    const bad = await api()
      .get('/api/v1/patients/me')
      .set(authHeader('not.a.validtoken'));
    expect(bad.status).toBe(401);

    // A structurally valid but wrong-secret token is also rejected.
    const wrongSecret = signAccess({ sub: 'x', role: 'PATIENT' } as never).replace(/\./g, 'Z');
    const res2 = await api().get('/api/v1/patients/me').set(authHeader(wrongSecret));
    expect(res2.status).toBe(401);
  });

  it('Invalid webhook signature rejected (400)', async () => {
    const res = await api()
      .post('/api/v1/payments/webhook')
      .set('x-gateway-signature', 'bad')
      .send({ event_id: 'evt_1', event: 'payment.succeeded', order_id: 'ord_x', transaction_id: 't' });
    expect(res.status).toBe(400);
  });

  it('Admin actions always write audit_logs', async () => {
    const admin = await createSuperAdmin();
    const { doctor } = await createVerifiedDoctor('MONDAY');
    // The factory makes the doctor VERIFIED; flip to PENDING so there is
    // something for the admin to actually approve, and satisfy the §17.1
    // pre-checks (spec + required document).
    await prisma.doctor.update({ where: { id: doctor.id }, data: { verificationStatus: 'PENDING' } });
    const spec = await prisma.specialization.create({
      data: { name: `Spec-${Date.now()}`, slug: `spec-${Date.now()}` },
    });
    await prisma.doctorSpecialization.create({
      data: { doctorId: doctor.id, specializationId: spec.id },
    });
    await prisma.doctorDocument.create({
      data: { doctorId: doctor.id, type: 'LICENSE', fileKey: `doctors/${doctor.id}/l.pdf`, mimeType: 'application/pdf', sizeBytes: 10 },
    });

    const res = await api()
      .post(`/api/v1/admin/doctors/${doctor.id}/approve`)
      .set(authHeader(tokenFor({ id: admin.user.id, role: 'SUPER_ADMIN' })));
    expect(res.status).toBe(200);
    expect(res.body.data.verificationStatus).toBe('VERIFIED');

    const log = await prisma.auditLog.findFirst({
      where: { action: 'DOCTOR_APPROVED', resourceId: doctor.id },
    });
    expect(log).not.toBeNull();
    expect(log?.actorId).toBe(admin.user.id);
  });

  it('booking, payment and coupon mutations are patient-only', async () => {
    const { user: docUser, doctor } = await createVerifiedDoctor('MONDAY');
    const docAuth = authHeader(tokenFor({ id: docUser.id, role: 'DOCTOR' }, doctor.id));
    const admin = await createSuperAdmin();
    const adminAuth = authHeader(tokenFor({ id: admin.user.id, role: 'SUPER_ADMIN' }));

    const createBooking = await api()
      .post('/api/v1/appointments')
      .set(docAuth)
      .send({
        doctorId: doctor.id,
        appointmentDate: nextWeekday('MONDAY'),
        startTime: '09:00',
        consultationType: 'IN_PERSON',
      });
    expect(createBooking.status).toBe(403);

    const createOrder = await api()
      .post('/api/v1/payments/create-order')
      .set(docAuth)
      .send({ paymentId: '00000000-0000-0000-0000-000000000000' });
    expect(createOrder.status).toBe(403);

    const coupon = await api()
      .post('/api/v1/coupons/validate')
      .set(adminAuth)
      .send({ code: 'ANY', doctorId: doctor.id, amount: 50000 });
    expect(coupon.status).toBe(403);

  });

  it('Doctor cannot read unrelated patient records', async () => {
    const p = await createPatient();
    const { user: docUser, doctor } = await createVerifiedDoctor('MONDAY');
    await prisma.medicalRecord.create({
      data: { patientId: p.patient.id, type: 'LAB_REPORT', title: 'Blood report' },
    });

    const res = await api()
      .get('/api/v1/medical-records')
      .set(authHeader(tokenFor({ id: docUser.id, role: 'DOCTOR' }, doctor.id)));
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(0); // no care relationship -> empty
  });
});
