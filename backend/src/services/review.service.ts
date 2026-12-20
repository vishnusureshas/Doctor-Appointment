import { prisma } from '../config/prisma';
import { AppError, Errors } from '../utils/errors';

// Reviews (guide §27): eligibility enforced per doc §38; aggregates recomputed
// inside the same transaction.

const REVIEW_STATUSES = new Set(['VISIBLE', 'HIDDEN', 'REPORTED', 'REMOVED']);

export const reviewService = {
  async create(
    patientId: string,
    dto: { appointmentId: string; rating: number; comment?: string },
  ) {
    const appt = await prisma.appointment.findUnique({
      where: { id: dto.appointmentId },
      include: { review: true },
    });
    if (!appt) throw Errors.notFound('Appointment');
    if (appt.patientId !== patientId) throw Errors.forbidden();
    if (appt.status !== 'COMPLETED') {
      throw new AppError(400, 'REVIEW_NOT_ELIGIBLE', 'Only completed appointments can be reviewed');
    }
    if (appt.review) {
      throw new AppError(409, 'REVIEW_EXISTS', 'A review already exists for this appointment');
    }

    return prisma.$transaction(async (tx) => {
      const review = await tx.review.create({
        data: {
          appointmentId: dto.appointmentId,
          patientId,
          doctorId: appt.doctorId,
          rating: dto.rating,
          comment: dto.comment,
        },
      });
      // Recompute doctor rating aggregates.
      const agg = await tx.review.aggregate({
        where: { doctorId: appt.doctorId, status: 'VISIBLE' },
        _avg: { rating: true },
        _count: true,
      });
      await tx.doctor.update({
        where: { id: appt.doctorId },
        data: { ratingAvg: agg._avg.rating ?? 0, ratingCount: agg._count },
      });
      return review;
    });
  },

  // Public: reviews for a doctor (visible only).
  async listForDoctor(doctorId: string, page: number, limit: number) {
    const where = { doctorId, status: 'VISIBLE' as const };
    const [data, total] = await Promise.all([
      prisma.review.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          rating: true,
          comment: true,
          doctorReply: true,
          createdAt: true,
          patient: { select: { fullName: true } },
        },
      }),
      prisma.review.count({ where }),
    ]);
    return { data, total };
  },

  // Patient reports a review.
  async report(patientId: string, id: string, reason: string) {
    const review = await prisma.review.findUnique({ where: { id } });
    if (!review) throw Errors.notFound('Review');
    if (review.patientId === patientId) {
      throw new AppError(409, 'REVIEW_REPORT_OWN', 'You cannot report your own review');
    }
    // Idempotent: repeated reports keep the first reason/flag.
    if (review.status === 'REPORTED') return review;
    if (review.status !== 'VISIBLE') {
      throw new AppError(409, 'REVIEW_REPORT_NOT_ALLOWED', 'Only visible reviews can be reported');
    }
    return prisma.review.update({
      where: { id },
      data: { status: 'REPORTED', reportedAt: new Date(), reportReason: reason },
    });
  },

  // Patient edits their own comment/rating (§49 PATCH /reviews/:id).
  async updateOwn(
    patientId: string,
    id: string,
    dto: { rating?: number; comment?: string },
  ) {
    if (
      dto.rating !== undefined &&
      (!Number.isInteger(dto.rating) || dto.rating < 1 || dto.rating > 5)
    ) {
      throw Errors.validation([{ path: ['rating'], message: 'Rating must be between 1 and 5' }]);
    }
    if (dto.comment !== undefined && dto.comment.length > 1000) {
      throw Errors.validation([{ path: ['comment'], message: 'Comment is too long' }]);
    }
    const review = await prisma.review.findUnique({ where: { id } });
    if (!review || review.patientId !== patientId) throw Errors.notFound('Review');
    if (review.status !== 'VISIBLE') {
      throw new AppError(409, 'REVIEW_LOCKED', 'This review can no longer be edited');
    }

    return prisma.$transaction(async (tx) => {
      const row = await tx.review.update({
        where: { id },
        data: {
          ...(dto.rating !== undefined ? { rating: dto.rating } : {}),
          ...(dto.comment !== undefined ? { comment: dto.comment } : {}),
        },
      });
      // Recompute aggregates if the rating changed.
      if (dto.rating !== undefined) {
        const agg = await tx.review.aggregate({
          where: { doctorId: review.doctorId, status: 'VISIBLE' },
          _avg: { rating: true },
          _count: true,
        });
        await tx.doctor.update({
          where: { id: review.doctorId },
          data: { ratingAvg: agg._avg.rating ?? 0, ratingCount: agg._count },
        });
      }
      return row;
    });
  },

  // Patient soft-deletes (REMOVED) their own review (§49 DELETE /reviews/:id).
  async deleteOwn(patientId: string, id: string) {
    const review = await prisma.review.findUnique({ where: { id } });
    if (!review || review.patientId !== patientId) throw Errors.notFound('Review');

    return prisma.$transaction(async (tx) => {
      const row = await tx.review.update({ where: { id }, data: { status: 'REMOVED' } });
      const agg = await tx.review.aggregate({
        where: { doctorId: review.doctorId, status: 'VISIBLE' },
        _avg: { rating: true },
        _count: true,
      });
      await tx.doctor.update({
        where: { id: review.doctorId },
        data: { ratingAvg: agg._avg.rating ?? 0, ratingCount: agg._count },
      });
      return row;
    });
  },

  // Doctor replies to a visible review.
  async reply(doctorId: string, id: string, reply: string) {
    const review = await prisma.review.findUnique({ where: { id } });
    if (!review || review.doctorId !== doctorId) throw Errors.forbidden();
    if (review.status !== 'VISIBLE') throw Errors.invalidTransition();
    return prisma.review.update({ where: { id }, data: { doctorReply: reply } });
  },

  // Admin moderation (guide §27.2) — caller writes the audit log.
  async moderate(id: string, status: 'VISIBLE' | 'HIDDEN' | 'REMOVED') {
    const review = await prisma.review.findUnique({ where: { id } });
    if (!review) throw Errors.notFound('Review');
    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.review.update({ where: { id }, data: { status } });
      const agg = await tx.review.aggregate({
        where: { doctorId: review.doctorId, status: 'VISIBLE' },
        _avg: { rating: true },
        _count: true,
      });
      await tx.doctor.update({
        where: { id: review.doctorId },
        data: { ratingAvg: agg._avg.rating ?? 0, ratingCount: agg._count },
      });
      return row;
    });
    return updated;
  },

  async listAdmin(filter: { status?: string }, page: number, limit: number) {
    if (filter.status && !REVIEW_STATUSES.has(filter.status)) {
      throw Errors.validation([{ path: ['status'], message: 'Unknown review status' }]);
    }
    const where = filter.status ? { status: filter.status as never } : {};
    const [data, total] = await Promise.all([
      prisma.review.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          doctor: { select: { id: true, fullName: true } },
          patient: { select: { id: true, fullName: true } },
        },
      }),
      prisma.review.count({ where }),
    ]);
    return { data, total };
  },
};
