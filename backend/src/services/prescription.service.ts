import { prisma } from '../config/prisma';
import { AppError, Errors } from '../utils/errors';
import { notify, patientUserId } from './notification.service';
import type { z } from 'zod';
import type {
  createPrescriptionSchema,
  updatePrescriptionSchema,
} from '../validators/healthcare.schema';

type CreateInput = z.infer<typeof createPrescriptionSchema>;
type UpdateInput = z.infer<typeof updatePrescriptionSchema>;

const OWNER_INCLUDE = {
  items: true,
  appointment: { select: { id: true, status: true, appointmentDate: true, startTime: true } },
  patient: { select: { id: true, fullName: true } },
  doctor: { select: { id: true, fullName: true, clinicName: true } },
} as const;

export const prescriptionService = {
  // Doctor creates for own CONFIRMED/ongoing appointment (guide §25.2).
  async create(doctorId: string, dto: CreateInput) {
    const appt = await prisma.appointment.findUnique({ where: { id: dto.appointmentId } });
    if (!appt || appt.doctorId !== doctorId) throw Errors.forbidden();
    if (!['CONFIRMED', 'COMPLETED'].includes(appt.status)) throw Errors.invalidTransition();

    return prisma.prescription.create({
      data: {
        appointmentId: dto.appointmentId,
        doctorId,
        patientId: appt.patientId,
        diagnosis: dto.diagnosis,
        instructions: dto.instructions,
        followUpDate: dto.followUpDate ? new Date(dto.followUpDate) : null,
        items: { create: dto.items },
      },
      include: OWNER_INCLUDE,
    });
  },

  async listForActor(actor: { role: string; profileId?: string }, page: number, limit: number) {
    if (actor.role === 'PATIENT') {
      // Drafts stay private to the doctor until explicitly published (guide 25.2).
      const where = { patientId: actor.profileId!, isPublished: true };
      const [data, total] = await Promise.all([
        prisma.prescription.findMany({
          where,
          include: OWNER_INCLUDE,
          orderBy: { createdAt: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
        }),
        prisma.prescription.count({ where }),
      ]);
      return { data, total };
    }
    if (actor.role === 'DOCTOR') {
      const where = { doctorId: actor.profileId! };
      const [data, total] = await Promise.all([
        prisma.prescription.findMany({
          where,
          include: OWNER_INCLUDE,
          orderBy: { createdAt: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
        }),
        prisma.prescription.count({ where }),
      ]);
      return { data, total };
    }
    throw Errors.forbidden();
  },

  async getForActor(id: string, actor: { role: string; profileId?: string }) {
    const rx = await prisma.prescription.findUnique({ where: { id }, include: OWNER_INCLUDE });
    if (!rx) throw Errors.notFound('Prescription');
    if (actor.role === 'PATIENT') {
      if (rx.patientId !== actor.profileId || !rx.isPublished) throw Errors.notFound('Prescription');
    }
    if (actor.role === 'DOCTOR' && rx.doctorId !== actor.profileId) throw Errors.forbidden();
    return rx;
  },

  async update(doctorId: string, id: string, dto: UpdateInput) {
    const rx = await prisma.prescription.findUnique({ where: { id } });
    if (!rx || rx.doctorId !== doctorId) throw Errors.forbidden();
    if (rx.isPublished) {
      throw new AppError(409, 'ALREADY_PUBLISHED', 'Published prescriptions cannot be edited');
    }
    const { items, ...data } = dto;
    return prisma.prescription.update({
      where: { id },
      data: {
        ...data,
        ...(data.followUpDate ? { followUpDate: new Date(data.followUpDate) } : {}),
        ...(items
          ? { items: { deleteMany: {}, create: items } }
          : {}),
      },
      include: OWNER_INCLUDE,
    });
  },

  async publish(doctorId: string, id: string) {
    const rx = await prisma.prescription.findUnique({ where: { id } });
    if (!rx || rx.doctorId !== doctorId) throw Errors.forbidden();
    const updated = await prisma.prescription.update({
      where: { id },
      data: { isPublished: true },
      include: OWNER_INCLUDE,
    });
    const user = await patientUserId(rx.patientId);
    if (user) {
      void notify(
        user,
        'PRESCRIPTION_CREATED',
        'New prescription',
        'A new prescription is available in your records.',
        { prescriptionId: id },
      ).catch(() => undefined);
    }
    return updated;
  },
};
