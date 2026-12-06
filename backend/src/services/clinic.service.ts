import { prisma } from '../config/prisma';
import { AppError, Errors } from '../utils/errors';
import { audit } from '../utils/audit';
import type {
  CreateClinicInput,
  UpdateClinicInput,
  CreateClinicScheduleInput,
  UpdateClinicScheduleInput,
} from '../validators/clinic.schema';
import type { UserRole } from '@prisma/client';

// Multiple clinics / locations (guide §53, Phase 2). Clinics are managed by
// admins (clinics.read / clinics.write); doctors can attach themselves to an
// active clinic and define their per-clinic weekly schedule.

interface Actor {
  userId: string;
  role: UserRole | string;
}

const overlaps = (aStart: string, aEnd: string, bStart: string, bEnd: string) =>
  aStart < bEnd && aEnd > bStart;

const CLINIC_PUBLIC_SELECT = {
  id: true,
  name: true,
  address: true,
  city: true,
  timezone: true,
  isActive: true,
} as const;

const CLINIC_ADMIN_INCLUDE = {
  _count: { select: { doctors: true, schedules: true, appointments: true } },
  doctors: {
    select: {
      doctor: { select: { id: true, fullName: true, verificationStatus: true } },
    },
  },
} as const;

export const clinicService = {
  // ---------- PUBLIC ----------

  listPublic() {
    return prisma.clinic.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      select: { ...CLINIC_PUBLIC_SELECT, _count: { select: { doctors: true } } },
    });
  },

  async getPublicById(id: string) {
    const row = await prisma.clinic.findFirst({
      where: { id, isActive: true },
      select: {
        ...CLINIC_PUBLIC_SELECT,
        doctors: {
          select: { doctor: { select: { id: true, fullName: true, profilePhoto: true } } },
        },
      },
    });
    if (!row) throw Errors.notFound('Clinic');
    return row;
  },

  // ---------- ADMIN ----------

  listAdmin() {
    return prisma.clinic.findMany({
      orderBy: { createdAt: 'desc' },
      include: CLINIC_ADMIN_INCLUDE,
    });
  },

  async create(input: CreateClinicInput, actor: Actor) {
    const row = await prisma.clinic.create({
      data: {
        name: input.name,
        address: input.address,
        city: input.city,
        timezone: input.timezone,
        isActive: input.isActive,
      },
    });
    await audit({
      actorId: actor.userId,
      actorRole: actor.role as UserRole,
      action: 'CLINIC_CREATED',
      resource: `clinic_${row.id}`,
      resourceId: row.id,
      newValue: row as unknown as object,
    });
    return row;
  },

  async update(id: string, input: UpdateClinicInput, actor: Actor) {
    const existing = await prisma.clinic.findUnique({ where: { id } });
    if (!existing) throw Errors.notFound('Clinic');
    const row = await prisma.clinic.update({ where: { id }, data: { ...input } });
    await audit({
      actorId: actor.userId,
      actorRole: actor.role as UserRole,
      action: 'CLINIC_UPDATED',
      resource: `clinic_${id}`,
      resourceId: id,
      oldValue: existing as unknown as object,
      newValue: row as unknown as object,
    });
    return row;
  },

  // Soft deactivation only — appointments/earnings history must survive.
  async deactivate(id: string, actor: Actor) {
    const existing = await prisma.clinic.findUnique({ where: { id } });
    if (!existing) throw Errors.notFound('Clinic');
    const row = await prisma.clinic.update({ where: { id }, data: { isActive: false } });
    await audit({
      actorId: actor.userId,
      actorRole: actor.role as UserRole,
      action: 'CLINIC_DEACTIVATED',
      resource: `clinic_${id}`,
      resourceId: id,
    });
    return row;
  },

  async assignDoctor(clinicId: string, doctorId: string, actor: Actor) {
    const [clinic, doctor] = await Promise.all([
      prisma.clinic.findUnique({ where: { id: clinicId } }),
      prisma.doctor.findFirst({ where: { id: doctorId, deletedAt: null } }),
    ]);
    if (!clinic) throw Errors.notFound('Clinic');
    if (!doctor) throw Errors.notFound('Doctor');

    const row = await prisma.doctorClinic.upsert({
      where: { doctorId_clinicId: { doctorId, clinicId } },
      update: {},
      create: { doctorId, clinicId },
    });
    await audit({
      actorId: actor.userId,
      actorRole: actor.role as UserRole,
      action: 'CLINIC_DOCTOR_ASSIGNED',
      resource: `clinic_${clinicId}`,
      resourceId: clinicId,
      newValue: { doctorId },
    });
    return row;
  },

  async unassignDoctor(clinicId: string, doctorId: string, actor: Actor) {
    const existing = await prisma.doctorClinic.findUnique({
      where: { doctorId_clinicId: { doctorId, clinicId } },
    });
    if (!existing) throw Errors.notFound('Clinic assignment');
    await prisma.$transaction(async (tx) => {
      await tx.clinicSchedule.deleteMany({ where: { clinicId, doctorId } });
      await tx.doctorClinic.delete({ where: { id: existing.id } });
    });
    await audit({
      actorId: actor.userId,
      actorRole: actor.role as UserRole,
      action: 'CLINIC_DOCTOR_UNASSIGNED',
      resource: `clinic_${clinicId}`,
      resourceId: clinicId,
      oldValue: { doctorId },
    });
  },

  // ---------- DOCTOR ----------

  listForDoctor(doctorId: string) {
    return prisma.doctorClinic.findMany({
      where: { doctorId },
      orderBy: { clinic: { name: 'asc' } },
      include: { clinic: true },
    });
  },

  // A doctor may attach themselves to any active clinic.
  async assignSelf(doctorId: string, clinicId: string) {
    const clinic = await prisma.clinic.findUnique({ where: { id: clinicId } });
    if (!clinic) throw Errors.notFound('Clinic');
    if (!clinic.isActive) throw new AppError(422, 'CLINIC_INACTIVE', 'Clinic is not active');
    return prisma.doctorClinic.upsert({
      where: { doctorId_clinicId: { doctorId, clinicId } },
      update: {},
      create: { doctorId, clinicId },
    });
  },

  async unassignSelf(doctorId: string, clinicId: string) {
    const existing = await prisma.doctorClinic.findUnique({
      where: { doctorId_clinicId: { doctorId, clinicId } },
    });
    if (!existing) throw Errors.notFound('Clinic assignment');
    await prisma.$transaction(async (tx) => {
      await tx.clinicSchedule.deleteMany({ where: { doctorId, clinicId } });
      await tx.doctorClinic.delete({ where: { id: existing.id } });
    });
  },

  listSchedules(doctorId: string, clinicId?: string) {
    return prisma.clinicSchedule.findMany({
      where: { doctorId, ...(clinicId ? { clinicId } : {}) },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
      include: { clinic: { select: { id: true, name: true, timezone: true } } },
    });
  },

  async createSchedule(doctorId: string, input: CreateClinicScheduleInput) {
    const [clinic, assignment] = await Promise.all([
      prisma.clinic.findUnique({ where: { id: input.clinicId } }),
      prisma.doctorClinic.findUnique({
        where: { doctorId_clinicId: { doctorId, clinicId: input.clinicId } },
      }),
    ]);
    if (!clinic) throw Errors.notFound('Clinic');
    if (!clinic.isActive) throw new AppError(422, 'CLINIC_INACTIVE', 'Clinic is not active');
    if (!assignment) {
      throw new AppError(422, 'CLINIC_NOT_ASSIGNED', 'Doctor is not assigned to this clinic');
    }

    const sameDay = await prisma.clinicSchedule.findMany({
      where: { doctorId, clinicId: input.clinicId, dayOfWeek: input.dayOfWeek },
    });
    const conflict = sameDay.some((row) =>
      overlaps(input.startTime, input.endTime, row.startTime, row.endTime),
    );
    if (conflict) {
      throw new AppError(409, 'AVAILABILITY_CONFLICT', 'Overlaps an existing clinic schedule');
    }

    return prisma.clinicSchedule.create({
      data: {
        doctorId,
        clinicId: input.clinicId,
        dayOfWeek: input.dayOfWeek,
        startTime: input.startTime,
        endTime: input.endTime,
        slotDuration: input.slotDuration ?? 20,
      },
    });
  },

  async updateSchedule(doctorId: string, id: string, input: UpdateClinicScheduleInput) {
    const current = await prisma.clinicSchedule.findUnique({ where: { id } });
    if (!current || current.doctorId !== doctorId) throw Errors.notFound('Clinic schedule');

    const day = input.dayOfWeek ?? current.dayOfWeek;
    const start = input.startTime ?? current.startTime;
    const end = input.endTime ?? current.endTime;
    if (start >= end) {
      throw new AppError(422, 'VALIDATION_ERROR', 'startTime must be before endTime');
    }

    const sameDay = await prisma.clinicSchedule.findMany({
      where: {
        doctorId,
        clinicId: current.clinicId,
        dayOfWeek: day,
        id: { not: id },
      },
    });
    const conflict = sameDay.some((row) => overlaps(start, end, row.startTime, row.endTime));
    if (conflict) {
      throw new AppError(409, 'AVAILABILITY_CONFLICT', 'Overlaps an existing clinic schedule');
    }

    return prisma.clinicSchedule.update({
      where: { id },
      data: { ...input },
    });
  },

  async deleteSchedule(doctorId: string, id: string) {
    const current = await prisma.clinicSchedule.findUnique({ where: { id } });
    if (!current || current.doctorId !== doctorId) throw Errors.notFound('Clinic schedule');
    await prisma.clinicSchedule.delete({ where: { id } });
  },
};
