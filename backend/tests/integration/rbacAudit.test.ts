import { describe, it, expect, beforeEach } from 'vitest';
import { api, tokenFor, authHeader } from '../helpers/app';
import {
  resetDb,
  createPatient,
  createAdmin,
  createSuperAdmin,
  createVerifiedDoctor,
  uniq,
} from '../helpers/db';
import { prisma } from '../../src/config/prisma';

const superAdmin = async () => {
  const { user } = await createSuperAdmin();
  return { user, header: authHeader(tokenFor({ id: user.id, role: 'SUPER_ADMIN' })) };
};

describe('RBAC AUDIT - doctor verification workflow', () => {
  beforeEach(resetDb);

  it('blocks suspended doctors from resubmitting and changing registration number', async () => {
    const { doctor, user } = await createVerifiedDoctor('MONDAY');
    await prisma.doctor.update({
      where: { id: doctor.id },
      data: { verificationStatus: 'SUSPENDED', isActive: false },
    });
    const header = authHeader(tokenFor({ id: user.id, role: 'DOCTOR' }, doctor.id));

    const submit = await api().post('/api/v1/doctors/me/submit').set(header);
    expect(submit.status).toBe(409);
    expect(submit.body.code).toBe('DOCTOR_SUSPENDED');

    const update = await api()
      .patch('/api/v1/doctors/me')
      .set(header)
      .send({ registrationNumber: 'REG-CHANGED-001' });
    expect(update.status).toBe(403);
  });

  it('enforces PENDING state for approve/reject and blocks double suspend', async () => {
    const { header } = await superAdmin();
    const { doctor: rejected } = await createVerifiedDoctor('MONDAY');
    await prisma.doctor.update({
      where: { id: rejected.id },
      data: { verificationStatus: 'REJECTED' },
    });
    const approve = await api()
      .post(`/api/v1/admin/doctors/${rejected.id}/approve`)
      .set(header);
    expect(approve.status).toBe(409);
    expect(approve.body.code).toBe('INVALID_STATUS_TRANSITION');

    const { doctor: verified } = await createVerifiedDoctor('MONDAY');
    const reject = await api()
      .post(`/api/v1/admin/doctors/${verified.id}/reject`)
      .set(header)
      .send({ reason: 'not eligible' });
    expect(reject.status).toBe(409);
    expect(reject.body.code).toBe('INVALID_STATUS_TRANSITION');

    const first = await api()
      .post(`/api/v1/admin/doctors/${verified.id}/suspend`)
      .set(header);
    expect(first.status).toBe(200);
    const second = await api()
      .post(`/api/v1/admin/doctors/${verified.id}/suspend`)
      .set(header);
    expect(second.status).toBe(409);
    expect(second.body.code).toBe('INVALID_STATUS_TRANSITION');
  });

  it('rejects reactivating an availability window that would overlap another', async () => {
    const { doctor, user } = await createVerifiedDoctor('MONDAY');
    const header = authHeader(tokenFor({ id: user.id, role: 'DOCTOR' }, doctor.id));

    const inactive = await prisma.doctorAvailability.create({
      data: {
        doctorId: doctor.id,
        dayOfWeek: 'MONDAY',
        startTime: '10:00',
        endTime: '11:00',
        slotDuration: 20,
        isActive: false,
      },
    });

    const conflict = await api()
      .patch(`/api/v1/doctors/me/availability/${inactive.id}`)
      .set(header)
      .send({ isActive: true });
    expect(conflict.status).toBe(409);
    expect(conflict.body.code).toBe('AVAILABILITY_CONFLICT');

    const invalid = await api()
      .patch(`/api/v1/doctors/me/availability/${inactive.id}`)
      .set(header)
      .send({ startTime: '10:00', endTime: '10:00' });
    expect(invalid.status).toBe(422);
  });
});

describe('RBAC AUDIT - admin users and staff', () => {
  beforeEach(resetDb);

  it('never returns passwordHash from admin user updates and validates filters', async () => {
    const { header } = await superAdmin();
    const { user: patient } = await createPatient();

    const update = await api()
      .patch(`/api/v1/admin/users/${patient.id}`)
      .set(header)
      .send({ emailVerified: false });
    expect(update.status).toBe(200);
    expect(update.body.data).not.toHaveProperty('passwordHash');
    expect(update.body.data.emailVerified).toBe(false);

    const badRole = await api().get('/api/v1/admin/users?role=NOT_A_ROLE').set(header);
    expect(badRole.status).toBe(422);
    const badStatus = await api().get('/api/v1/admin/users?status=NOT_A_STATUS').set(header);
    expect(badStatus.status).toBe(422);
  });

  it('limits admin staff provisioning to SUPER_ADMIN even when admins.write is granted', async () => {
    const { user: actor } = await createAdmin(['admins.write']);
    const header = authHeader(tokenFor({ id: actor.id, role: 'ADMIN' }));
    const role = await prisma.adminRole.create({
      data: { name: `OPS_AUDIT_${Date.now()}_${Math.random().toString(36).slice(2)}` },
    });

    const res = await api()
      .post('/api/v1/admin/admin-users')
      .set(header)
      .send({
        email: uniq('staff'),
        password: 'Password123!',
        fullName: 'Ops Audit',
        roleId: role.id,
      });
    expect(res.status).toBe(403);
  });

  it('maps invalid UUID path identifiers to 422 instead of 500', async () => {
    const { header } = await superAdmin();
    const res = await api().get('/api/v1/admin/users/not-a-uuid').set(header);
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });
});

describe('RBAC AUDIT - admin mutations audit, validation and secrets', () => {
  beforeEach(resetDb);

  it('audits specialization create/update/delete', async () => {
    const { header, user: admin } = await superAdmin();
    const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
    const created = await api()
      .post('/api/v1/admin/specializations')
      .set(header)
      .send({ name: `Audit Spec ${suffix}` });
    expect(created.status).toBe(201);
    const id = created.body.data.id;

    const updated = await api()
      .patch(`/api/v1/admin/specializations/${id}`)
      .set(header)
      .send({ icon: 'stethoscope.svg' });
    expect(updated.status).toBe(200);

    const removed = await api()
      .delete(`/api/v1/admin/specializations/${id}`)
      .set(header);
    expect(removed.status).toBe(200);

    const actions = await prisma.auditLog.findMany({
      where: { actorId: admin.id, resourceId: id },
      select: { action: true },
    });
    expect(actions.map((row) => row.action).sort()).toEqual([
      'SPECIALIZATION_CREATED',
      'SPECIALIZATION_DELETED',
      'SPECIALIZATION_UPDATED',
    ]);
  });

  it('validates critical settings before writing and audits valid updates', async () => {
    const { header, user: admin } = await superAdmin();
    const badLeave = await api()
      .patch('/api/v1/admin/settings')
      .set(header)
      .send({ key: 'leave_policy', value: 'INVALID' });
    expect(badLeave.status).toBe(422);

    const badRefund = await api()
      .patch('/api/v1/admin/settings')
      .set(header)
      .send({ key: 'refund_policy', value: { hours24: 100 } });
    expect(badRefund.status).toBe(422);

    const badMaintenance = await api()
      .patch('/api/v1/admin/settings')
      .set(header)
      .send({ key: 'maintenance_mode', value: 'true' });
    expect(badMaintenance.status).toBe(422);

    const good = await api()
      .patch('/api/v1/admin/settings')
      .set(header)
      .send({ key: 'maintenance_mode', value: true });
    expect(good.status).toBe(200);
    try {
      const audit = await prisma.auditLog.findFirst({
        where: { actorId: admin.id, action: 'SETTING_UPDATED', resourceId: 'maintenance_mode' },
      });
      expect(audit).not.toBeNull();
    } finally {
      await api()
        .patch('/api/v1/admin/settings')
        .set(header)
        .send({ key: 'maintenance_mode', value: false });
    }
  });

  it('enforces the complaint status workflow and validates list filters', async () => {
    const { user: patient } = await createPatient();
    const complaint = await prisma.complaint.create({
      data: {
        createdBy: patient.id,
        subject: 'Billing issue',
        description: 'Charged twice for the same appointment',
      },
    });
    const { user: admin } = await createAdmin(['complaints.read', 'complaints.manage']);
    const header = authHeader(tokenFor({ id: admin.id, role: 'ADMIN' }));

    const skip = await api()
      .patch(`/api/v1/admin/complaints/${complaint.id}`)
      .set(header)
      .send({ status: 'RESOLVED', resolution: 'Done' });
    expect(skip.status).toBe(409);
    expect(skip.body.code).toBe('INVALID_STATUS_TRANSITION');

    const start = await api()
      .patch(`/api/v1/admin/complaints/${complaint.id}`)
      .set(header)
      .send({ status: 'IN_PROGRESS' });
    expect(start.status).toBe(200);

    const reopen = await api()
      .patch(`/api/v1/admin/complaints/${complaint.id}`)
      .set(header)
      .send({ status: 'OPEN' });
    expect(reopen.status).toBe(409);

    const resolve = await api()
      .patch(`/api/v1/admin/complaints/${complaint.id}`)
      .set(header)
      .send({ status: 'RESOLVED', resolution: 'Refunded duplicate charge' });
    expect(resolve.status).toBe(200);

    const terminal = await api()
      .patch(`/api/v1/admin/complaints/${complaint.id}`)
      .set(header)
      .send({ status: 'REJECTED' });
    expect(terminal.status).toBe(409);

    const badStatus = await api()
      .get('/api/v1/admin/complaints?status=BAD')
      .set(header);
    expect(badStatus.status).toBe(422);
    const badPriority = await api()
      .get('/api/v1/admin/complaints?priority=BAD')
      .set(header);
    expect(badPriority.status).toBe(422);
  });

  it('validates admin appointment/report/dashboard filters and hides payment payloads', async () => {
    const { user: admin } = await createAdmin([
      'appointments.read',
      'payments.read',
      'reports.read',
      'dashboard.read',
    ]);
    const header = authHeader(tokenFor({ id: admin.id, role: 'ADMIN' }));

    const appointmentStatus = await api()
      .get('/api/v1/admin/appointments?status=BOGUS')
      .set(header);
    expect(appointmentStatus.status).toBe(422);
    const appointmentDate = await api()
      .get('/api/v1/admin/appointments?from=not-a-date')
      .set(header);
    expect(appointmentDate.status).toBe(422);
    const appointmentDoctor = await api()
      .get('/api/v1/admin/appointments?doctorId=not-a-uuid')
      .set(header);
    expect(appointmentDoctor.status).toBe(422);

    const reportFrom = await api().get('/api/v1/reports?from=not-a-date').set(header);
    expect(reportFrom.status).toBe(422);
    const dashboardRange = await api().get('/api/v1/admin/dashboard?range=bogus').set(header);
    expect(dashboardRange.status).toBe(422);

    const { patient } = await createPatient();
    const { doctor } = await createVerifiedDoctor('MONDAY');
    await prisma.payment.create({
      data: {
        patientId: patient.id,
        doctorId: doctor.id,
        gateway: 'razorpay',
        orderId: uniq('order'),
        amount: 50000,
        status: 'SUCCESS',
        gatewayPayload: { secret: 'must-not-leak' },
      },
    });
    const payments = await api().get('/api/v1/admin/payments').set(header);
    expect(payments.status).toBe(200);
    expect(payments.body.data).toHaveLength(1);
    expect(payments.body.data[0]).not.toHaveProperty('gatewayPayload');
  });

  it('enforces CMS DRAFT -> PUBLISHED -> ARCHIVED transitions', async () => {
    const { header } = await superAdmin();
    const slug = `audit-cms-${Date.now()}`;
    const created = await api()
      .post('/api/v1/admin/cms')
      .set(header)
      .send({ slug, title: 'Audit', body: 'Content' });
    expect(created.status).toBe(201);
    const id = created.body.data.id;

    const publish = await api()
      .patch(`/api/v1/admin/cms/${id}`)
      .set(header)
      .send({ status: 'PUBLISHED' });
    expect(publish.status).toBe(200);

    const backToDraft = await api()
      .patch(`/api/v1/admin/cms/${id}`)
      .set(header)
      .send({ status: 'DRAFT' });
    expect(backToDraft.status).toBe(409);
    expect(backToDraft.body.code).toBe('INVALID_STATUS_TRANSITION');

    const archive = await api()
      .patch(`/api/v1/admin/cms/${id}`)
      .set(header)
      .send({ status: 'ARCHIVED' });
    expect(archive.status).toBe(200);

    const republish = await api()
      .post(`/api/v1/admin/cms/${id}/publish`)
      .set(header);
    expect(republish.status).toBe(409);
  });
});

describe('RBAC AUDIT - private file access permissions', () => {
  beforeEach(resetDb);

  it('requires the matching permission for admin file access and audits it', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const doctorFileKey = `doctors/${doctor.id}/certificate.pdf`;
    await prisma.doctorDocument.create({
      data: {
        doctorId: doctor.id,
        type: 'CERTIFICATE',
        fileKey: doctorFileKey,
        mimeType: 'application/pdf',
        sizeBytes: 10,
      },
    });

    const { patient } = await createPatient();
    const recordFileKey = `records/${patient.id}/report.pdf`;
    await prisma.medicalRecord.create({
      data: {
        patientId: patient.id,
        type: 'LAB_REPORT',
        title: 'Blood report',
        fileKey: recordFileKey,
      },
    });

    const { user: doctorReader } = await createAdmin(['doctors.read']);
    const doctorHeader = authHeader(tokenFor({ id: doctorReader.id, role: 'ADMIN' }));
    const allowedDoc = await api()
      .get(`/api/v1/files/${encodeURIComponent(doctorFileKey)}/signed-url`)
      .set(doctorHeader);
    expect(allowedDoc.status).toBe(200);

    const deniedRecord = await api()
      .get(`/api/v1/files/${encodeURIComponent(recordFileKey)}/signed-url`)
      .set(doctorHeader);
    expect(deniedRecord.status).toBe(403);

    const { user: recordsReader } = await createAdmin(['medical_records.read']);
    const recordsHeader = authHeader(tokenFor({ id: recordsReader.id, role: 'ADMIN' }));
    const allowedRecord = await api()
      .get(`/api/v1/files/${encodeURIComponent(recordFileKey)}/signed-url`)
      .set(recordsHeader);
    expect(allowedRecord.status).toBe(200);

    const deniedDoc = await api()
      .get(`/api/v1/files/${encodeURIComponent(doctorFileKey)}/signed-url`)
      .set(recordsHeader);
    expect(deniedDoc.status).toBe(403);

    const audits = await prisma.auditLog.findMany({
      where: { action: 'FILE_ACCESS' },
      select: { actorId: true, resourceId: true },
    });
    expect(audits).toEqual(
      expect.arrayContaining([
        { actorId: doctorReader.id, resourceId: doctorFileKey },
        { actorId: recordsReader.id, resourceId: recordFileKey },
      ]),
    );
    expect(audits).toHaveLength(2);
  });
});
