import { prisma } from '../config/prisma';
import { Errors } from '../utils/errors';
import { notify } from './notification.service';
import type { z } from 'zod';
import type {
  createComplaintSchema,
  updateComplaintSchema,
} from '../validators/healthcare.schema';

type CreateInput = z.infer<typeof createComplaintSchema>;
type UpdateInput = z.infer<typeof updateComplaintSchema>;

// Complaints (guide §28): OPEN -> IN_PROGRESS -> RESOLVED | REJECTED.
// Every change is audited by the caller.

const COMPLAINT_STATUSES = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'REJECTED'] as const;
const COMPLAINT_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const;

const ALLOWED_TRANSITIONS: Record<string, readonly string[]> = {
  OPEN: ['IN_PROGRESS'],
  IN_PROGRESS: ['RESOLVED', 'REJECTED'],
  RESOLVED: [],
  REJECTED: [],
};

export const complaintService = {
  async create(userId: string, dto: CreateInput) {
    if (dto.appointmentId) {
      const appt = await prisma.appointment.findUnique({
        where: { id: dto.appointmentId },
        include: { patient: { select: { userId: true } } },
      });
      if (!appt || appt.patient.userId !== userId) throw Errors.forbidden();
    }
    return prisma.complaint.create({
      data: {
        createdBy: userId,
        appointmentId: dto.appointmentId,
        subject: dto.subject,
        description: dto.description,
        priority: dto.priority ?? 'MEDIUM',
      },
    });
  },

  async listOwn(userId: string, page: number, limit: number) {
    const where = { createdBy: userId };
    const [data, total] = await Promise.all([
      prisma.complaint.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.complaint.count({ where }),
    ]);
    return { data, total };
  },

  async getOwn(userId: string, id: string) {
    const row = await prisma.complaint.findUnique({ where: { id } });
    if (!row || row.createdBy !== userId) throw Errors.notFound('Complaint');
    return row;
  },

  async listAdmin(filter: { status?: string; priority?: string }, page: number, limit: number) {
    if (filter.status && !COMPLAINT_STATUSES.includes(filter.status as (typeof COMPLAINT_STATUSES)[number])) {
      throw Errors.validation([{ path: ['status'], message: 'Invalid complaint status filter' }]);
    }
    if (
      filter.priority &&
      !COMPLAINT_PRIORITIES.includes(filter.priority as (typeof COMPLAINT_PRIORITIES)[number])
    ) {
      throw Errors.validation([{ path: ['priority'], message: 'Invalid complaint priority filter' }]);
    }
    const where = {
      ...(filter.status ? { status: filter.status as never } : {}),
      ...(filter.priority ? { priority: filter.priority as never } : {}),
    };
    const [data, total] = await Promise.all([
      prisma.complaint.findMany({
        where,
        orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
        include: { creator: { select: { id: true, email: true, role: true } } },
      }),
      prisma.complaint.count({ where }),
    ]);
    return { data, total };
  },

  async update(id: string, dto: UpdateInput) {
    const existing = await prisma.complaint.findUnique({ where: { id } });
    if (!existing) throw Errors.notFound('Complaint');
    if (
      dto.status &&
      dto.status !== existing.status &&
      !ALLOWED_TRANSITIONS[existing.status].includes(dto.status)
    ) {
      throw Errors.invalidTransition();
    }
    const updated = await prisma.complaint.update({ where: { id }, data: { ...dto } });

    // Notify the creator on status changes (guide §28).
    if (dto.status && dto.status !== existing.status) {
      void notify(
        existing.createdBy,
        'COMPLAINT_UPDATED',
        'Complaint updated',
        `Your complaint "${existing.subject}" is now ${dto.status}.`,
        { complaintId: id },
      ).catch(() => undefined);
    }
    return updated;
  },
};
