import type { RequestHandler } from 'express';
import type { UserRole } from '@prisma/client';
import { medicalRecordService } from '../services/medicalRecord.service';
import { prisma } from '../config/prisma';
import { verifyFileSignature, decodeKey, isSafeFileKey } from '../utils/signedUrl';
import { createPrivateFileUrl, readPrivateFile } from '../utils/storage';
import { audit } from '../utils/audit';
import { ok } from '../utils/response';
import { requireAuth } from '../utils/request';
import { Errors } from '../utils/errors';

// Private files (guide §35.2): ownership check -> short-lived signed URL;
// the download endpoint re-verifies the signature. No permanent public URLs.

async function adminHasPermission(userId: string, role: string, permission: string) {
  if (role === 'SUPER_ADMIN') return true;
  if (role !== 'ADMIN') return false;
  const admin = await prisma.adminUser.findUnique({
    where: { userId },
    include: { role: { include: { permissions: { include: { permission: true } } } } },
  });
  if (!admin || !admin.isActive) return false;
  return admin.role.permissions.some((rp) => rp.permission.code === permission);
}

async function assertFileAccess(
  userId: string,
  role: string,
  fileKey: string,
): Promise<boolean> {
  // §26: every admin access to sensitive medical/verification files is audited.
  const auditAdminAccess = async (resource: string) => {
    await audit({
      actorId: userId,
      actorRole: role as UserRole,
      action: 'FILE_ACCESS',
      resource,
      resourceId: fileKey,
    });
  };

  // Doctor verification documents (§17): owner doctor or permitted admins only.
  if (fileKey.startsWith('doctors/')) {
    const doctorId = fileKey.split('/')[1];
    const doctor = await prisma.doctor.findUnique({ where: { id: doctorId } });
    if (doctor?.userId === userId) return true;
    if (role === 'ADMIN' || role === 'SUPER_ADMIN') {
      if (!(await adminHasPermission(userId, role, 'doctors.read'))) return false;
      const document = await prisma.doctorDocument.findFirst({ where: { fileKey } });
      if (!document) return false;
      await auditAdminAccess('doctor_document');
      return true;
    }
    return false;
  }
  // Patient medical records (§26).
  if (fileKey.startsWith('records/')) {
    if (role === 'ADMIN' || role === 'SUPER_ADMIN') {
      if (!(await adminHasPermission(userId, role, 'medical_records.read'))) return false;
      const record = await prisma.medicalRecord.findFirst({ where: { fileKey } });
      if (!record) return false;
      await auditAdminAccess('medical_record');
      return true;
    }
    return medicalRecordService.canAccessFile(userId, role, fileKey);
  }
  return false;
}

export const fileController = {
  signedUrl: (async (req, res, next) => {
    try {
      const auth = requireAuth(req);
      const fileKey = decodeKey(req.params.fileKey);
      if (!isSafeFileKey(fileKey)) throw Errors.notFound('File');
      if (!(await assertFileAccess(auth.userId, auth.role, fileKey))) throw Errors.forbidden();
      ok(res, 'Signed URL', await createPrivateFileUrl(fileKey));
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  download: (async (req, res, next) => {
    try {
      const fileKey = decodeKey(req.params.fileKey);
      const exp = String(req.query.exp ?? '');
      const sig = String(req.query.sig ?? '');
      if (!isSafeFileKey(fileKey) || !verifyFileSignature(fileKey, exp, sig)) {
        return res
          .status(403)
          .json({ success: false, message: 'Invalid or expired link', code: 'FORBIDDEN', errors: [] });
      }
      const file = await readPrivateFile(fileKey);
      if (!file) {
        return res
          .status(404)
          .json({ success: false, message: 'File not found', code: 'NOT_FOUND', errors: [] });
      }
      if (file.sizeBytes !== undefined) {
        res.setHeader('Content-Length', String(file.sizeBytes));
      }
      res.setHeader('Content-Type', file.contentType);
      res.setHeader('Cache-Control', 'private, no-store');
      file.stream.pipe(res);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,
};
