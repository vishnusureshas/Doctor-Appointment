import { describe, it, expect, beforeEach } from 'vitest';
import crypto from 'crypto';
import { api, tokenFor, authHeader } from '../helpers/app';
import { resetDb, createPatient, createVerifiedDoctor, createSuperAdmin, nextWeekday, uniq } from '../helpers/db';
import { prisma } from '../../src/config/prisma';

// Coverage for the endpoints wired up from guide §49 (refunds, availability
// alias, public settings, reports, admin staff, refund retry, admin
// reschedule), §31 (cancellation notification) and §51.3 (/metrics).

const sign = (orderId: string, txnId: string) =>
  crypto.createHmac('sha256', 'test_webhook_secret').update(`${orderId}.${txnId}`).digest('hex');

// Book + confirm via the real API path (hold -> payment verify -> CONFIRMED).
// Each step is asserted so a failure surfaces the real cause instead of a
// confusing null appointment later.
async function confirmedBooking(
  doctorId: string,
  patientProfileId: string,
  patientUserId: string,
  date: string,
  startTime = '09:00',
) {
  const create = await api()
    .post('/api/v1/appointments')
    .set(authHeader(tokenFor({ id: patientUserId, role: 'PATIENT' }, patientProfileId)))
    .send({ doctorId, appointmentDate: date, startTime, consultationType: 'IN_PERSON' });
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
  return { appointment, token: tokenFor({ id: patientUserId, role: 'PATIENT' }, patientProfileId) };
}

const superAdminToken = () =>
  createSuperAdmin().then(({ user }) => ({
    user,
    header: authHeader(tokenFor({ id: user.id, role: 'SUPER_ADMIN' })),
  }));

describe('PUBLIC SETTINGS (§34.2 / §49)', () => {
  beforeEach(resetDb);

  it('GET /api/v1/settings returns the safe subset without auth', async () => {
    const res = await api().get('/api/v1/settings');
    expect(res.status).toBe(200);
    const data = res.body.data;
    expect(data.cancellation_window_hours).toBe(12);
    expect(data.refund_policy).toEqual({ hours24: 100, hours12: 50 });
    expect(data.timezone).toBe('Asia/Kolkata');
    expect(data.currency).toBe('INR');
    expect(data.slot_duration_minutes).toBe(20);
    expect(data.payment_mode).toBe('test_sandbox');
    // Never leak privileged keys through the public endpoint.
    expect(Object.keys(data).sort()).toEqual(
      ['cancellation_window_hours', 'currency', 'leave_policy', 'payment_mode', 'refund_policy', 'slot_duration_minutes', 'timezone'].sort(),
    );
  });
});

describe('AVAILABILITY ALIAS (§49)', () => {
  beforeEach(resetDb);

  it('GET /api/v1/availability/doctors/:id aliases the doctor availability', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const date = nextWeekday('MONDAY');
    const res = await api().get(
      `/api/v1/availability/doctors/${doctor.id}?date=${date}&consultationType=IN_PERSON`,
    );
    expect(res.status).toBe(200);
    expect(res.body.data.slots).toContain('09:00');
  });
});

describe('PATIENT REFUNDS ROUTER (§22 / §49)', () => {
  beforeEach(resetDb);

  it('lists only the authenticated patient’s own refunds', async () => {
    const { user, patient } = await createPatient();
    const other = await createPatient();

    const mine = await prisma.payment.create({
      data: { patientId: patient.id, gateway: 'razorpay', orderId: uniq('ord'), amount: 10000, status: 'REFUND_PENDING' },
    });
    await prisma.refund.create({
      data: { paymentId: mine.id, amount: 10000, status: 'PENDING', idempotencyKey: `refund_${mine.id}_1` },
    });
    const theirs = await prisma.payment.create({
      data: { patientId: other.patient.id, gateway: 'razorpay', orderId: uniq('ord'), amount: 20000, status: 'REFUND_PENDING' },
    });
    await prisma.refund.create({
      data: { paymentId: theirs.id, amount: 20000, status: 'PENDING', idempotencyKey: `refund_${theirs.id}_1` },
    });

    const res = await api()
      .get('/api/v1/refunds')
      .set(authHeader(tokenFor({ id: user.id, role: 'PATIENT' }, patient.id)));
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].amount).toBe(10000);
    expect(res.body.pagination).toMatchObject({ page: 1, limit: 20, total: 1 });
  });

  it('GET /api/v1/refunds/:id → 404 for another patient’s refund', async () => {
    const { user, patient } = await createPatient();
    const other = await createPatient();
    const p = await prisma.payment.create({
      data: { patientId: other.patient.id, gateway: 'razorpay', orderId: uniq('ord'), amount: 5000, status: 'REFUND_PENDING' },
    });
    const foreign = await prisma.refund.create({
      data: { paymentId: p.id, amount: 5000, status: 'PENDING', idempotencyKey: `refund_${p.id}_1` },
    });

    const res = await api()
      .get(`/api/v1/refunds/${foreign.id}`)
      .set(authHeader(tokenFor({ id: user.id, role: 'PATIENT' }, patient.id)));
    expect(res.status).toBe(404);
  });
});

describe('REPORTS (§33 / §49)', () => {
  beforeEach(resetDb);

  it('summary is readable with reports.read; patients are forbidden', async () => {
    const { header } = await superAdminToken();
    const res = await api().get('/api/v1/reports').set(header);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveProperty('appointments');
    expect(res.body.data).toHaveProperty('revenue');
    expect(res.body.data).toHaveProperty('doctors');
    expect(res.body.data.revenue).toMatchObject({ gross: 0, refunds: 0 });

    const { user, patient } = await createPatient();
    const denied = await api()
      .get('/api/v1/reports')
      .set(authHeader(tokenFor({ id: user.id, role: 'PATIENT' }, patient.id)));
    expect(denied.status).toBe(403);
    expect(denied.body.code).toBe('FORBIDDEN');
  });

  it('POST /api/v1/reports/export returns CSV with an audit log', async () => {
    const { header } = await superAdminToken();
    const res = await api().post('/api/v1/reports/export').set(header).query({ from: '2026-01-01', to: '2026-12-31' });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.text.split('\n')[0]).toBe('id,date,start,status,type,amount,currency,created_at');

    const audit = await prisma.auditLog.findFirst({ where: { action: 'REPORT_EXPORTED' } });
    expect(audit).not.toBeNull();
  });
});

describe('ADMIN STAFF (§49 /admin/admin-users)', () => {
  beforeEach(resetDb);

  it('creates, lists and updates an admin user', async () => {
    const { header, user: actor } = await superAdminToken();
    const role = await prisma.adminRole.upsert({
      where: { name: 'OPERATIONS' },
      update: {},
      create: { name: 'OPERATIONS' },
    });
    const email = uniq('staff');

    const created = await api()
      .post('/api/v1/admin/admin-users')
      .set(header)
      .send({ email, password: 'Password123!', fullName: 'Ops Staff', roleId: role.id });
    expect(created.status).toBe(201);
    expect(created.body.data.role).toBe('OPERATIONS');

    // users.role stays the RBAC source of truth (§5.2).
    const userRow = await prisma.user.findUnique({ where: { email } });
    expect(userRow?.role).toBe('ADMIN');
    expect(userRow?.status).toBe('ACTIVE');

    const list = await api().get('/api/v1/admin/admin-users').set(header);
    expect(list.status).toBe(200);
    // The seeded super admin + the newly created staff member.
    expect(list.body.pagination.total).toBe(2);
    expect(list.body.data.map((a: { user: { email: string } }) => a.user.email)).toContain(email);

    const updated = await api()
      .patch(`/api/v1/admin/admin-users/${created.body.data.id}`)
      .set(header)
      .send({ fullName: 'Ops Staff Jr', isActive: false });
    expect(updated.status).toBe(200);
    expect(updated.body.data.fullName).toBe('Ops Staff Jr');
    expect(updated.body.data.isActive).toBe(false);

    const audit = await prisma.auditLog.findFirst({
      where: { action: 'ADMIN_CREATED', actorId: actor.id },
    });
    expect(audit).not.toBeNull();
  });

  it('rejects a non-super-admin actor (403)', async () => {
    const { header } = await superAdminToken();
    void header; // role guard: regular admins cannot be provisioned via PATIENT role
    const { user, patient } = await createPatient();
    const denied = await api()
      .get('/api/v1/admin/admin-users')
      .set(authHeader(tokenFor({ id: user.id, role: 'PATIENT' }, patient.id)));
    expect(denied.status).toBe(403);
  });

  it('validates the create payload (422)', async () => {
    const { header } = await superAdminToken();
    const res = await api().post('/api/v1/admin/admin-users').set(header).send({ email: 'not-an-email' });
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });
});

describe('ADMIN REFUND RETRY (§49)', () => {
  beforeEach(resetDb);

  const seed = async (status: 'FAILED' | 'SUCCESS') => {
    const { user, patient } = await createPatient();
    void user;
    const payment = await prisma.payment.create({
      data: { patientId: patient.id, gateway: 'razorpay', orderId: uniq('ord'), amount: 50000, status: 'REFUND_PENDING' },
    });
    const refund = await prisma.refund.create({
      data: { paymentId: payment.id, amount: 50000, status, idempotencyKey: `refund_${payment.id}_${status}` },
    });
    return { user, refund };
  };

  it('re-queues a failed refund -> PENDING + audit log', async () => {
    const { header, user: actor } = await superAdminToken();
    const { refund } = await seed('FAILED');

    const res = await api().post(`/api/v1/admin/refunds/${refund.id}/retry`).set(header);
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('PENDING');

    const audit = await prisma.auditLog.findFirst({
      where: { action: 'REFUND_RETRIED', actorId: actor.id, resourceId: refund.id },
    });
    expect(audit).not.toBeNull();
  });

  it('a settled refund cannot be retried (409)', async () => {
    const { header } = await superAdminToken();
    const { refund } = await seed('SUCCESS');

    const res = await api().post(`/api/v1/admin/refunds/${refund.id}/retry`).set(header);
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('INVALID_STATUS_TRANSITION');
  });
});

describe('ADMIN RESCHEDULE (§49)', () => {
  beforeEach(resetDb);

  it('reschedules a confirmed appointment (reserve-then-release) and writes an audit log', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const { user, patient } = await createPatient();
    const date = nextWeekday('MONDAY');
    const { appointment } = await confirmedBooking(doctor.id, patient.id, user.id, date);
    const { header, user: admin } = await superAdminToken();

    const res = await api()
      .post(`/api/v1/admin/appointments/${appointment.id}/reschedule`)
      .set(header)
      .send({ appointmentDate: date, startTime: '10:00' });
    expect(res.status).toBe(201);

    const old = await prisma.appointment.findUnique({ where: { id: appointment.id } });
    const fresh = await prisma.appointment.findUnique({ where: { id: res.body.data.id } });
    expect(old?.status).toBe('RESCHEDULED');
    expect(fresh?.status).toBe('CONFIRMED');
    expect(fresh?.startTime).toBe('10:00');
    expect(fresh?.rescheduledFromId).toBe(appointment.id);

    const audit = await prisma.auditLog.findFirst({
      where: { action: 'APPOINTMENT_RESCHEDULED', actorId: admin.id },
    });
    expect(audit).not.toBeNull();
  });

  it('rejects a missing/taken slot (409) and an invalid body (422)', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const { user, patient } = await createPatient();
    const date = nextWeekday('MONDAY');
    const { appointment } = await confirmedBooking(doctor.id, patient.id, user.id, date);
    const { header } = await superAdminToken();

    const invalidBody = await api()
      .post(`/api/v1/admin/appointments/${appointment.id}/reschedule`)
      .set(header)
      .send({ appointmentDate: 'not-a-date', startTime: '99:99' });
    expect(invalidBody.status).toBe(422);

    const badSlot = await api()
      .post(`/api/v1/admin/appointments/${appointment.id}/reschedule`)
      .set(header)
      .send({ appointmentDate: date, startTime: '07:00' });
    expect(badSlot.status).toBe(409);
    expect(badSlot.body.code).toBe('SLOT_UNAVAILABLE');

    const old = await prisma.appointment.findUnique({ where: { id: appointment.id } });
    expect(old?.status).toBe('CONFIRMED'); // untouched after both failures
  });
});

describe('CANCELLATION NOTIFICATION (§31 / §38.2)', () => {
  beforeEach(resetDb);

  it('dispatches APPOINTMENT_CANCELLED to the patient on cancel', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const { user, patient } = await createPatient();
    const date = nextWeekday('MONDAY');
    const { appointment, token } = await confirmedBooking(doctor.id, patient.id, user.id, date);

    const cancel = await api()
      .post(`/api/v1/appointments/${appointment.id}/cancel`)
      .set(authHeader(token))
      .send({ reason: 'plans changed' });
    expect(cancel.status).toBe(200);

    const notif = await prisma.notification.findFirst({
      where: { userId: user.id, type: 'APPOINTMENT_CANCELLED' },
    });
    expect(notif).not.toBeNull();
  });
});

describe('METRICS (§51.3)', () => {
  it('GET /metrics exposes Prometheus text format', async () => {
    const res = await api().get('/metrics');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/plain');
    expect(res.text).toContain('# TYPE http_requests_total counter');
    expect(res.text).toContain('http_requests_total{method="GET",status="200"}');
    expect(res.text).toContain('process_uptime_seconds');
  });
});