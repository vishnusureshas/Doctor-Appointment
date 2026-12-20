import { prisma } from '../config/prisma';
import { logger } from '../config/logger';
import { notify } from './notification.service';
import { indexDoctor } from './ai/indexing.service';
import { AppError, Errors } from '../utils/errors';
import { savePrivateFile } from '../utils/storage';
import type { z } from 'zod';
import type { VerificationStatus } from '@prisma/client';
import type { updateDoctorSchema } from '../validators/doctor.schema';

type UpdateDoctorInput = z.infer<typeof updateDoctorSchema>;

const PENDING_REG_PREFIX = 'PENDING-';
const REQUIRED_DOCUMENT_TYPES = ['CERTIFICATE', 'LICENSE'];
const ALLOWED_VERIFICATION_STATUSES: VerificationStatus[] = ['PENDING', 'VERIFIED', 'REJECTED', 'SUSPENDED'];

const DOCTOR_ADMIN_INCLUDE = {
  user: { select: { id: true, email: true, status: true } },
  specializations: { include: { specialization: true } },
  documents: true,
};

export const doctorService = {
  async getMe(doctorId: string) {
    const doctor = await prisma.doctor.findUnique({
      where: { id: doctorId },
      include: {
        specializations: { include: { specialization: true } },
        documents: true,
      },
    });
    if (!doctor) throw Errors.notFound('Doctor');
    return doctor;
  },

  async updateMe(doctorId: string, data: UpdateDoctorInput) {
    const doctor = await prisma.doctor.findUnique({ where: { id: doctorId } });
    if (!doctor) throw Errors.notFound('Doctor');

    // Registration number is locked once the doctor is verified or suspended (admin-governed).
    if (
      data.registrationNumber &&
      ['VERIFIED', 'SUSPENDED'].includes(doctor.verificationStatus)
    ) {
      throw Errors.forbidden();
    }

    const { specializationIds, ...doctorData } = data;

    const updated = await prisma.$transaction(async (tx) => {
      if (specializationIds) {
        const unique = [...new Set(specializationIds)];
        const found = await tx.specialization.count({
          where: { id: { in: unique }, deletedAt: null, isActive: true },
        });
        if (found !== unique.length) {
          throw Errors.validation([
            { path: ['specializationIds'], message: 'One or more specializations are invalid' },
          ]);
        }
        await tx.doctorSpecialization.deleteMany({ where: { doctorId } });
        if (unique.length) {
          await tx.doctorSpecialization.createMany({
            data: unique.map((specializationId) => ({ doctorId, specializationId })),
          });
        }
      }

      return tx.doctor.update({
        where: { id: doctorId },
        data: doctorData,
        include: {
          specializations: { include: { specialization: true } },
          documents: true,
        },
      });
    });

    void indexDoctor(doctorId).catch((e: unknown) =>
      logger.warn(`AI reindex after profile update failed: ${(e as Error).message}`),
    );
    return updated;
  },

  async addDocument(
    doctorId: string,
    input: { type: string; buffer: Buffer; originalName: string; mimeType: string },
  ) {
    const doctor = await prisma.doctor.findUnique({ where: { id: doctorId } });
    if (!doctor) throw Errors.notFound('Doctor');

    const stored = await savePrivateFile({
      buffer: input.buffer,
      originalName: input.originalName,
      contentType: input.mimeType,
      folder: `doctors/${doctorId}`,
    });

    return prisma.doctorDocument.create({
      data: {
        doctorId,
        type: input.type,
        fileKey: stored.fileKey,
        mimeType: input.mimeType,
        sizeBytes: stored.sizeBytes,
        status: 'PENDING',
      },
    });
  },

  // §17.1 — doctor submits completed profile for admin review.
  async submitForVerification(doctorId: string) {
    const doctor = await prisma.doctor.findUnique({
      where: { id: doctorId },
      include: { specializations: true, documents: true },
    });
    if (!doctor) throw Errors.notFound('Doctor');
    if (doctor.verificationStatus === 'VERIFIED') {
      throw new AppError(409, 'ALREADY_VERIFIED', 'Doctor is already verified');
    }
    if (doctor.verificationStatus === 'SUSPENDED') {
      throw new AppError(409, 'DOCTOR_SUSPENDED', 'Suspended doctors cannot submit for verification');
    }

    const errors: unknown[] = [];
    if (!doctor.registrationNumber || doctor.registrationNumber.startsWith(PENDING_REG_PREFIX)) {
      errors.push({ path: ['registrationNumber'], message: 'Registration number is required' });
    }
    if (!doctor.qualification) {
      errors.push({ path: ['qualification'], message: 'Qualification is required' });
    }
    if (doctor.specializations.length === 0) {
      errors.push({ path: ['specializationIds'], message: 'At least one specialization is required' });
    }
    const hasRequiredDocument = doctor.documents.some((d) => REQUIRED_DOCUMENT_TYPES.includes(d.type));
    if (!hasRequiredDocument) {
      errors.push({ path: ['documents'], message: 'A certificate or license document is required' });
    }
    if (errors.length) throw Errors.validation(errors);

    return prisma.doctor.update({
      where: { id: doctorId },
      data: { verificationStatus: 'PENDING', rejectionReason: null },
    });
  },

  // ---------- ADMIN REVIEW (§17.2) ----------

  // §49 — full doctor roster for admin (optionally filtered by verification status).
  list(verificationStatus?: string) {
    if (verificationStatus && !ALLOWED_VERIFICATION_STATUSES.includes(verificationStatus as VerificationStatus)) {
      throw Errors.validation([
        { path: ['verificationStatus'], message: 'Invalid verification status filter' },
      ]);
    }
    return prisma.doctor.findMany({
      where: {
        deletedAt: null,
        ...(verificationStatus
          ? { verificationStatus: verificationStatus as VerificationStatus }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      include: DOCTOR_ADMIN_INCLUDE,
    });
  },

  listPending() {
    return prisma.doctor.findMany({
      where: { verificationStatus: 'PENDING', deletedAt: null },
      orderBy: { createdAt: 'asc' },
      include: DOCTOR_ADMIN_INCLUDE,
    });
  },

  async approve(adminId: string, doctorId: string) {
    const result = await prisma.$transaction(async (tx) => {
      const doctor = await tx.doctor.findUnique({
        where: { id: doctorId },
        include: { specializations: true, documents: true },
      });
      if (!doctor) throw Errors.notFound('Doctor');
      if (doctor.verificationStatus === 'VERIFIED') {
        throw new AppError(409, 'ALREADY_VERIFIED', 'Doctor is already verified');
      }
      if (doctor.verificationStatus !== 'PENDING') {
        throw Errors.invalidTransition();
      }

      // A doctor may only be approved after completing the §17.1 submit checks:
      // real registration number, qualification, >=1 specialization, >=1 required document.
      const errors: unknown[] = [];
      if (!doctor.registrationNumber || doctor.registrationNumber.startsWith(PENDING_REG_PREFIX)) {
        errors.push({ path: ['registrationNumber'], message: 'Registration number is required' });
      }
      if (!doctor.qualification) {
        errors.push({ path: ['qualification'], message: 'Qualification is required' });
      }
      if (doctor.specializations.length === 0) {
        errors.push({ path: ['specializations'], message: 'At least one specialization is required' });
      }
      if (!doctor.documents.some((d) => REQUIRED_DOCUMENT_TYPES.includes(d.type))) {
        errors.push({ path: ['documents'], message: 'A certificate or license document is required' });
      }
      if (errors.length) throw Errors.validation(errors);

      const updated = await tx.doctor.update({
        where: { id: doctorId },
        data: {
          verificationStatus: 'VERIFIED',
          isActive: true,
          reviewedBy: adminId,
          reviewedAt: new Date(),
          rejectionReason: null,
        },
      });
      await tx.doctorDocument.updateMany({
        where: { doctorId, status: 'PENDING' },
        data: { status: 'VERIFIED' },
      });
      await tx.auditLog.create({
        data: {
          actorId: adminId,
          action: 'DOCTOR_APPROVED',
          resource: `doctor_${doctorId}`,
          resourceId: doctorId,
        },
      });
      return { updated, userId: doctor.userId };
    });

    // §31: dispatch the outcome AFTER commit (fire-and-forget, never blocks).
    void notify(
      result.userId,
      'DOCTOR_VERIFIED',
      'Profile verified',
      'Your doctor profile has been approved. Patients can now book appointments with you.',
      { doctorId },
    ).catch((e: unknown) => logger.warn(`DOCTOR_VERIFIED notify failed: ${(e as Error).message}`));
    void indexDoctor(doctorId).catch((e: unknown) =>
      logger.warn(`AI reindex after doctor approval failed: ${(e as Error).message}`),
    );
    return result.updated;
  },

  async reject(adminId: string, doctorId: string, reason: string) {
    const result = await prisma.$transaction(async (tx) => {
      const doctor = await tx.doctor.findUnique({ where: { id: doctorId } });
      if (!doctor) throw Errors.notFound('Doctor');
      if (doctor.verificationStatus !== 'PENDING') throw Errors.invalidTransition();

      const updated = await tx.doctor.update({
        where: { id: doctorId },
        data: {
          verificationStatus: 'REJECTED',
          rejectionReason: reason,
          reviewedBy: adminId,
          reviewedAt: new Date(),
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: adminId,
          action: 'DOCTOR_REJECTED',
          resource: `doctor_${doctorId}`,
          resourceId: doctorId,
          newValue: { reason },
        },
      });
      return { updated, userId: doctor.userId };
    });

    void notify(
      result.userId,
      'DOCTOR_REJECTED',
      'Profile not approved',
      'Your doctor profile was not approved. Please review the feedback and resubmit.',
      { doctorId, reason },
    ).catch((e: unknown) => logger.warn(`DOCTOR_REJECTED notify failed: ${(e as Error).message}`));
    return result.updated;
  },

  async suspend(adminId: string, doctorId: string) {
    const result = await prisma.$transaction(async (tx) => {
      const doctor = await tx.doctor.findUnique({ where: { id: doctorId } });
      if (!doctor) throw Errors.notFound('Doctor');
      if (doctor.verificationStatus === 'SUSPENDED') throw Errors.invalidTransition();

      const updated = await tx.doctor.update({
        where: { id: doctorId },
        data: {
          verificationStatus: 'SUSPENDED',
          isActive: false,
          reviewedBy: adminId,
          reviewedAt: new Date(),
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: adminId,
          action: 'DOCTOR_SUSPENDED',
          resource: `doctor_${doctorId}`,
          resourceId: doctorId,
        },
      });
      return { updated, userId: doctor.userId };
    });

    void notify(
      result.userId,
      'DOCTOR_SUSPENDED',
      'Profile suspended',
      'Your doctor profile has been suspended. Contact support for details.',
      { doctorId },
    ).catch((e: unknown) => logger.warn(`DOCTOR_SUSPENDED notify failed: ${(e as Error).message}`));
    return result.updated;
  },
};
