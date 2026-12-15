import { describe, it, expect, beforeEach } from 'vitest';
import { api, tokenFor, authHeader } from '../helpers/app';
import {
  resetDb,
  createAdmin,
  createPatient,
  createSuperAdmin,
  createVerifiedDoctor,
  uniq,
} from '../helpers/db';
import { prisma } from '../../src/config/prisma';

// Phase 7 admin prerequisites: permission exposure, admin role catalog,
// appointment filters and real pagination totals.

describe('ADMIN PERMISSIONS (§49.2)', () => {
  beforeEach(resetDb);

  it('returns admin permissions on login and /users/me', async () => {
    const { user } = await createAdmin(['users.read', 'dashboard.read']);

    const login = await api()
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: 'Password123!' });
    expect(login.status).toBe(200);
    expect(login.body.data.user.permissions).toEqual(
      expect.arrayContaining(['users.read', 'dashboard.read']),
    );

    const me = await api()
      .get('/api/v1/users/me')
      .set(authHeader(login.body.data.accessToken));
    expect(me.status).toBe(200);
    expect(me.body.data.permissions).toEqual(expect.arrayContaining(['dashboard.read']));
  });

  it('lists admin roles with their permission codes', async () => {
    await createSuperAdmin();
    const { user } = await createAdmin(['admins.read']);

    const res = await api()
      .get('/api/v1/admin/admin-roles')
      .set(authHeader(tokenFor({ id: user.id, role: 'ADMIN' })));
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThan(0);
    expect(res.body.data.every((role: { permissions: string[] }) => Array.isArray(role.permissions))).toBe(
      true,
    );
  });
});

describe('ADMIN APPOINTMENT MANAGEMENT PERMISSIONS', () => {
  beforeEach(resetDb);

  const missingAppointmentId = '00000000-0000-4000-8000-000000000000';

  it('allows appointments.manage to cancel and reschedule', async () => {
    const { user } = await createAdmin(['appointments.manage']);
    const headers = authHeader(tokenFor({ id: user.id, role: 'ADMIN' }));

    const cancel = await api()
      .post(`/api/v1/admin/appointments/${missingAppointmentId}/cancel`)
      .set(headers)
      .send({ reason: 'test' });
    expect(cancel.status).toBe(404);

    const reschedule = await api()
      .post(`/api/v1/admin/appointments/${missingAppointmentId}/reschedule`)
      .set(headers)
      .send({ appointmentDate: '2030-01-07', startTime: '09:00' });
    expect(reschedule.status).toBe(404);
  });

  it('denies appointment actions without manage or the specific permission', async () => {
    const { user } = await createAdmin(['appointments.read']);
    const headers = authHeader(tokenFor({ id: user.id, role: 'ADMIN' }));

    const cancel = await api()
      .post(`/api/v1/admin/appointments/${missingAppointmentId}/cancel`)
      .set(headers)
      .send({});
    expect(cancel.status).toBe(403);

    const reschedule = await api()
      .post(`/api/v1/admin/appointments/${missingAppointmentId}/reschedule`)
      .set(headers)
      .send({ appointmentDate: '2030-01-07', startTime: '09:00' });
    expect(reschedule.status).toBe(403);
  });
});

describe('ADMIN LIST FILTERS & TOTALS (§32/§49)', () => {
  beforeEach(resetDb);

  it('filters admin appointments by doctor and paginates correctly', async () => {
    const { user } = await createAdmin(['appointments.read']);
    const { doctor: doctorA } = await createVerifiedDoctor('MONDAY');
    const { doctor: doctorB } = await createVerifiedDoctor('MONDAY');
    const { patient } = await createPatient();

    await prisma.appointment.createMany({
      data: [
        {
          patientId: patient.id,
          doctorId: doctorA.id,
          appointmentDate: new Date('2030-01-07T00:00:00.000Z'),
          startTime: '09:00',
          endTime: '09:20',
          consultationType: 'IN_PERSON',
          status: 'CONFIRMED',
          fee: 50000,
          payableAmount: 50000,
        },
        {
          patientId: patient.id,
          doctorId: doctorA.id,
          appointmentDate: new Date('2030-01-08T00:00:00.000Z'),
          startTime: '09:20',
          endTime: '09:40',
          consultationType: 'IN_PERSON',
          status: 'CONFIRMED',
          fee: 50000,
          payableAmount: 50000,
        },
        {
          patientId: patient.id,
          doctorId: doctorB.id,
          appointmentDate: new Date('2030-01-07T00:00:00.000Z'),
          startTime: '10:00',
          endTime: '10:20',
          consultationType: 'IN_PERSON',
          status: 'CONFIRMED',
          fee: 50000,
          payableAmount: 50000,
        },
      ],
    });

    const res = await api()
      .get(`/api/v1/admin/appointments?doctorId=${doctorA.id}&limit=1`)
      .set(authHeader(tokenFor({ id: user.id, role: 'ADMIN' })));
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].doctorId).toBe(doctorA.id);
    expect(res.body.pagination).toMatchObject({ page: 1, limit: 1, total: 2, totalPages: 2 });
  });

  it('returns the real coupon total, not the page length', async () => {
    const { user } = await createAdmin(['coupons.read']);
    for (let i = 0; i < 3; i += 1) {
      await prisma.coupon.create({
        data: {
          code: `TOTAL${i}${Date.now()}`,
          discountType: 'PERCENT',
          discountValue: 10,
          startAt: new Date('2029-01-01T00:00:00.000Z'),
          expiresAt: new Date('2030-01-01T00:00:00.000Z'),
        },
      });
    }

    const res = await api()
      .get('/api/v1/admin/coupons?limit=1')
      .set(authHeader(tokenFor({ id: user.id, role: 'ADMIN' })));
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.pagination).toMatchObject({ total: 3, totalPages: 3 });
  });

  it('returns a real review total', async () => {
    const { user } = await createAdmin(['reviews.read']);
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const { patient } = await createPatient();

    for (let i = 0; i < 2; i += 1) {
      const appointment = await prisma.appointment.create({
        data: {
          patientId: patient.id,
          doctorId: doctor.id,
          appointmentDate: new Date('2030-02-01T00:00:00.000Z'),
          startTime: `0${i + 9}:00`,
          endTime: `0${i + 9}:20`,
          consultationType: 'IN_PERSON',
          status: 'COMPLETED',
          fee: 50000,
          payableAmount: 50000,
        },
      });
      await prisma.review.create({
        data: {
          appointmentId: appointment.id,
          doctorId: doctor.id,
          patientId: patient.id,
          rating: 5,
          comment: uniq(`review${i}`),
        },
      });
    }

    const res = await api()
      .get('/api/v1/admin/reviews?limit=1')
      .set(authHeader(tokenFor({ id: user.id, role: 'ADMIN' })));
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.pagination).toMatchObject({ total: 2, totalPages: 2 });
  });
});
