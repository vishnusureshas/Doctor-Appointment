import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { api, tokenFor, authHeader } from '../helpers/app';
import { resetDb, createPatient, createVerifiedDoctor } from '../helpers/db';
import { deletePrivateFile } from '../../src/utils/storage';

const pdf = Buffer.from('%PDF-1.4\nprivate file');

describe('FILE UPLOADS (35.1-35.2)', () => {
  const storedKeys: string[] = [];

  beforeEach(resetDb);

  afterEach(async () => {
    await Promise.all(storedKeys.splice(0).map((key) => deletePrivateFile(key)));
  });

  it('doctor uploads a private document and downloads it via a signed URL', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const token = tokenFor({ id: doctor.userId, role: 'DOCTOR' }, doctor.id);

    const uploadRes = await api()
      .post('/api/v1/doctors/me/documents')
      .set(authHeader(token))
      .field('type', 'CERTIFICATE')
      .attach('file', pdf, { filename: 'certificate.pdf', contentType: 'application/pdf' });

    expect(uploadRes.status).toBe(201);
    const fileKey = uploadRes.body.data.fileKey as string;
    storedKeys.push(fileKey);
    expect(fileKey).toMatch(new RegExp(`^doctors/${doctor.id}/[a-f0-9-]+\\.pdf$`));
    expect(uploadRes.body.data.mimeType).toBe('application/pdf');
    expect(uploadRes.body.data.sizeBytes).toBe(pdf.length);

    const signed = await api()
      .get(`/api/v1/files/${encodeURIComponent(fileKey)}/signed-url`)
      .set(authHeader(token));
    expect(signed.status).toBe(200);
    expect(signed.body.data.expiresInMs).toBe(5 * 60 * 1000);

    const download = await api().get(signed.body.data.url);
    expect(download.status).toBe(200);
    expect(download.headers['content-length']).toBe(String(pdf.length));
    expect(download.headers['cache-control']).toBe('private, no-store');
  });

  it('denies signed URLs to unrelated users and tampered signatures', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const doctorToken = tokenFor({ id: doctor.userId, role: 'DOCTOR' }, doctor.id);
    const { user: otherUser, patient: otherPatient } = await createPatient();

    const uploadRes = await api()
      .post('/api/v1/doctors/me/documents')
      .set(authHeader(doctorToken))
      .field('type', 'LICENSE')
      .attach('file', pdf, { filename: 'license.pdf', contentType: 'application/pdf' });
    const fileKey = uploadRes.body.data.fileKey as string;
    storedKeys.push(fileKey);

    const signed = await api()
      .get(`/api/v1/files/${encodeURIComponent(fileKey)}/signed-url`)
      .set(authHeader(tokenFor({ id: otherUser.id, role: 'PATIENT' }, otherPatient.id)));
    expect(signed.status).toBe(403);

    const download = await api()
      .get(`/api/v1/files/${encodeURIComponent(fileKey)}`)
      .query({ exp: Date.now() + 60_000, sig: 'tampered' });
    expect(download.status).toBe(403);
  });

  it('stores patient medical records privately', async () => {
    const { user, patient } = await createPatient();
    const token = tokenFor({ id: user.id, role: 'PATIENT' }, patient.id);

    const uploadRes = await api()
      .post('/api/v1/medical-records')
      .set(authHeader(token))
      .field('type', 'LAB_REPORT')
      .field('title', 'Blood test')
      .attach('file', pdf, { filename: 'blood-test.pdf', contentType: 'application/pdf' });

    expect(uploadRes.status).toBe(201);
    const fileKey = uploadRes.body.data.fileKey as string;
    storedKeys.push(fileKey);
    expect(fileKey).toMatch(new RegExp(`^records/${patient.id}/[a-f0-9-]+\\.pdf$`));

    const signed = await api()
      .get(`/api/v1/files/${encodeURIComponent(fileKey)}/signed-url`)
      .set(authHeader(token));
    expect(signed.status).toBe(200);

    const other = await createPatient();
    const denied = await api()
      .get(`/api/v1/files/${encodeURIComponent(fileKey)}/signed-url`)
      .set(authHeader(tokenFor({ id: other.user.id, role: 'PATIENT' }, other.patient.id)));
    expect(denied.status).toBe(403);
  });

  it('rejects unsupported MIME types', async () => {
    const { doctor } = await createVerifiedDoctor('MONDAY');
    const token = tokenFor({ id: doctor.userId, role: 'DOCTOR' }, doctor.id);

    const res = await api()
      .post('/api/v1/doctors/me/documents')
      .set(authHeader(token))
      .field('type', 'CERTIFICATE')
      .attach('file', Buffer.from('not allowed'), {
        filename: 'notes.txt',
        contentType: 'text/plain',
      });

    expect(res.status).toBe(422);
    expect(res.body.code).toBe('UNSUPPORTED_FILE_TYPE');
  });
});
