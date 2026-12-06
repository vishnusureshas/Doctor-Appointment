import type { RequestHandler } from 'express';
import { prisma } from '../config/prisma';
import { logger } from '../config/logger';
import { scheduleService } from '../services/schedule.service';
import { notify } from '../services/notification.service';
import { ok } from '../utils/response';
import { requireProfileId } from '../utils/request';

export const doctorScheduleController = {
  // ---------- Availability ----------
  listAvailability: (async (req, res, next) => {
    try {
      ok(res, 'Availability', await scheduleService.listAvailability(requireProfileId(req)));
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  createAvailability: (async (req, res, next) => {
    try {
      const row = await scheduleService.createAvailability(requireProfileId(req), req.body);
      ok(res, 'Availability created', row, 201);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  updateAvailability: (async (req, res, next) => {
    try {
      const row = await scheduleService.updateAvailability(
        requireProfileId(req),
        req.params.id,
        req.body,
      );
      ok(res, 'Availability updated', row);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  deleteAvailability: (async (req, res, next) => {
    try {
      await scheduleService.deleteAvailability(requireProfileId(req), req.params.id);
      ok(res, 'Availability deleted');
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  // ---------- Leaves ----------
  listLeaves: (async (req, res, next) => {
    try {
      ok(res, 'Leaves', await scheduleService.listLeaves(requireProfileId(req)));
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  createLeave: (async (req, res, next) => {
    try {
      const doctorId = requireProfileId(req);
      const { leave, affectedAppointments } = await scheduleService.createLeave(doctorId, req.body);
      // §18.2 AUTO_FLAG: alert the affected patients AND the admin team.
      // notify() only awaits DB writes (its queue dispatch is fire-and-forget),
      // so awaiting here never blocks on Redis and the alerts are guaranteed
      // to exist when the response returns.
      if (leave.affectsBooked && affectedAppointments.length) {
        const patientUserIds = await Promise.all(
          affectedAppointments.map((a) =>
            prisma.patient.findUnique({ where: { id: a.patientId }, select: { userId: true } }),
          ),
        );
        const admins = await prisma.adminUser.findMany({
          where: { isActive: true },
          select: { userId: true },
        });
        const targets = [
          ...patientUserIds.flatMap((p) => (p ? [p.userId] : [])),
          ...admins.map((a) => a.userId),
        ];
        const appointmentIds = affectedAppointments.map((a) => a.id);
        await Promise.all(
          targets.map((uid) =>
            notify(
              uid,
              'LEAVE_CONFLICT',
              'Doctor unavailable',
              'An upcoming appointment may need rescheduling. Our support team will follow up.',
              { leaveId: leave.id, appointmentIds },
            ).catch((e: unknown) => logger.warn(`LEAVE_CONFLICT notify failed: ${(e as Error).message}`)),
          ),
        );
      }
      ok(res, 'Leave created', leave, 201);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  deleteLeave: (async (req, res, next) => {
    try {
      await scheduleService.deleteLeave(requireProfileId(req), req.params.id);
      ok(res, 'Leave deleted');
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  // ---------- Blocked slots ----------
  listBlockedSlots: (async (req, res, next) => {
    try {
      const date = typeof req.query.date === 'string' ? req.query.date : undefined;
      ok(res, 'Blocked slots', await scheduleService.listBlockedSlots(requireProfileId(req), date));
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  createBlockedSlot: (async (req, res, next) => {
    try {
      const row = await scheduleService.createBlockedSlot(requireProfileId(req), req.body);
      ok(res, 'Blocked slot created', row, 201);
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  deleteBlockedSlot: (async (req, res, next) => {
    try {
      await scheduleService.deleteBlockedSlot(requireProfileId(req), req.params.id);
      ok(res, 'Blocked slot deleted');
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,
};
