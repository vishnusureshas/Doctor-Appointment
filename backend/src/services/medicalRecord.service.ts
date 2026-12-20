import { prisma } from '../config/prisma';
import { Errors } from '../utils/errors';
import { savePrivateFile } from '../utils/storage';

// Medical records (guide §26 / doc §37, §76):
// - Patient -> own records only
// - Doctor -> records tied to their appointments (care relationship)
// - Admin -> separate, audited endpoint (not exposed here)

const MEDICAL_RECORD_TYPES = new Set([
  'CONSULTATION',
  'PRESCRIPTION',
  'LAB_REPORT',
  'MEDICAL_DOCUMENT',
  'DIAGNOSIS',
]);

// Patients can only upload their own lab reports / medical documents; clinical
// record types (consultation, prescription, diagnosis) are doctor-authored.
const PATIENT_UPLOAD_TYPES = new Set(['LAB_REPORT', 'MEDICAL_DOCUMENT']);

export const medicalRecordService = {
  async listForActor(actor: { role: string; profileId?: string }, type?: string, page = 1, limit = 20) {
    if (type && !MEDICAL_RECORD_TYPES.has(type)) {
      throw Errors.validation([{ path: ['type'], message: 'Unknown medical record type' }]);
    }
    let where = {};
    if (actor.role === 'PATIENT') {
      where = { patientId: actor.profileId!, ...(type ? { type: type as never } : {}) };
    } else if (actor.role === 'DOCTOR') {
      where = {
        OR: [{ doctorId: actor.profileId }, { appointment: { doctorId: actor.profileId } }],
        ...(type ? { type: type as never } : {}),
      };
    } else {
      throw Errors.forbidden(); // admins use a separate, audited endpoint
    }
    const [data, total] = await Promise.all([
      prisma.medicalRecord.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.medicalRecord.count({ where }),
    ]);
    return { data, total };
  },

  // Single record with the same access policy as the list (guide §26).
  async getForActor(actor: { role: string; profileId?: string }, id: string) {
    const record = await prisma.medicalRecord.findUnique({ where: { id } });
    if (!record) throw Errors.notFound('Medical record');

    if (actor.role === 'PATIENT') {
      if (record.patientId !== actor.profileId) throw Errors.forbidden();
      return record;
    }
    if (actor.role === 'DOCTOR') {
      if (record.doctorId === actor.profileId) return record;
      if (record.appointmentId) {
        const appt = await prisma.appointment.findUnique({ where: { id: record.appointmentId } });
        if (appt?.doctorId === actor.profileId) return record;
      }
      throw Errors.forbidden();
    }
    throw Errors.forbidden(); // admins use a separate, audited endpoint
  },

  // Admin access — dedicated, audited endpoint (guide §26 / Appendix A).
  async listForAdmin(
    filter: { type?: string; patientId?: string; doctorId?: string } = {},
    page = 1,
    limit = 20,
  ) {
    if (filter.type && !MEDICAL_RECORD_TYPES.has(filter.type)) {
      throw Errors.validation([{ path: ['type'], message: 'Unknown medical record type' }]);
    }
    const where = {
      ...(filter.type ? { type: filter.type as never } : {}),
      ...(filter.patientId ? { patientId: filter.patientId } : {}),
      ...(filter.doctorId ? { doctorId: filter.doctorId } : {}),
    };
    const [data, total] = await Promise.all([
      prisma.medicalRecord.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.medicalRecord.count({ where }),
    ]);
    return { data, total };
  },

  async getForAdmin(id: string) {
    const record = await prisma.medicalRecord.findUnique({ where: { id } });
    if (!record) throw Errors.notFound('Medical record');
    return record;
  },

  // Patient uploads own permitted docs (guide §26).
  async createByPatient(
    patientId: string,
    input: {
      type: string;
      title: string;
      notes?: string;
      appointmentId?: string;
      file?: { buffer: Buffer; originalName: string; mimeType?: string };
    },
  ) {
    if (!PATIENT_UPLOAD_TYPES.has(input.type)) {
      throw Errors.validation([
        {
          path: ['type'],
          message: 'Patients may only upload LAB_REPORT or MEDICAL_DOCUMENT records',
        },
      ]);
    }
    if (input.appointmentId) {
      const appt = await prisma.appointment.findUnique({ where: { id: input.appointmentId } });
      if (!appt || appt.patientId !== patientId) throw Errors.forbidden();
    }

    let stored: { fileKey: string; sizeBytes: number } | null = null;
    if (input.file) {
      stored = await savePrivateFile({
        buffer: input.file.buffer,
        originalName: input.file.originalName,
        contentType: input.file.mimeType,
        folder: `records/${patientId}`,
      });
    }

    return prisma.medicalRecord.create({
      data: {
        patientId,
        type: input.type as never,
        title: input.title,
        notes: input.notes,
        appointmentId: input.appointmentId,
        fileKey: stored?.fileKey,
      },
    });
  },

  // Ownership lookup used by the signed-URL endpoint (§35.2).
  async canAccessFile(userId: string, role: string, fileKey: string) {
    const record = await prisma.medicalRecord.findFirst({ where: { fileKey } });
    if (!record) return false;
    if (role === 'PATIENT') {
      const patient = await prisma.patient.findUnique({ where: { id: record.patientId } });
      return patient?.userId === userId;
    }
    if (role === 'DOCTOR') {
      if (record.doctorId) {
        const doctor = await prisma.doctor.findUnique({ where: { id: record.doctorId } });
        if (doctor?.userId === userId) return true;
      }
      if (record.appointmentId) {
        const appt = await prisma.appointment.findUnique({ where: { id: record.appointmentId } });
        if (appt) {
          const doctor = await prisma.doctor.findUnique({ where: { id: appt.doctorId } });
          if (doctor?.userId === userId) return true;
        }
      }
      return false;
    }
    return false;
  },
};
