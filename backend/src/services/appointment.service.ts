import { prisma } from '../config/prisma';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { AppError, Errors } from '../utils/errors';
import { apptInstant } from '../utils/timezone';
import { assertTransition } from '../utils/stateMachine';
import { validateBookingSlot } from '../utils/slotValidation';
import { buildVideoMeeting, createVideoToken, videoRoomName } from '../utils/videoProvider';
import { availabilityService } from './availability.service';
import { couponService } from './coupon.service';
import { refundService } from './refund.service';
import { getSetting } from './settings.service';
import {
  notify,
  patientUserId,
  doctorUserId,
  defaultChannels,
} from './notification.service';
import { AppointmentStatus } from '@prisma/client';
import type { ConsultationType, Prisma } from '@prisma/client';

// Appointment engine (guide §20, §23, §24).

export interface CreateAppointmentDto {
  doctorId: string;
  clinicId?: string;
  appointmentDate: string;
  startTime: string;
  consultationType: 'IN_PERSON' | 'VIDEO' | 'PHONE';
  reason?: string;
  couponCode?: string;
}

const HOLD_TTL_MS = 10 * 60 * 1000;

const APPOINTMENT_STATUSES = new Set<string>(Object.values(AppointmentStatus));

// Serialize bookings/reschedules for the same doctor + date. This closes the
// check-then-insert race across clinics (the clinic-scoped unique index cannot
// catch the same instant booked at two different clinics).
async function lockDoctorDate(tx: Prisma.TransactionClient, doctorId: string, date: string) {
  // $executeRaw does not deserialize the (void) return column, unlike $queryRaw.
  await tx.$executeRawUnsafe(
    'SELECT pg_advisory_xact_lock(hashtext($1::text)::bigint)',
    `${doctorId}:${date}`,
  );
}

// A payment can be captured by the gateway and then lose the appointment
// insert race (slot taken by another booking). The DB transaction rolls back,
// leaving the money captured with no appointment — refund it automatically.
async function refundSlotConflict(orderId: string) {
  try {
    const payment = await prisma.payment.findFirst({
      where: { OR: [{ orderId }, { gatewayOrderId: orderId }] },
    });
    if (!payment || payment.amount <= 0) return;
    // A true concurrent winner marks the payment SUCCESS; never refund that.
    if (['SUCCESS', 'REFUND_PENDING', 'REFUNDED', 'PARTIALLY_REFUNDED'].includes(payment.status)) {
      return;
    }

    const refund = await prisma.$transaction((tx) =>
      refundService.createRefund(
        tx,
        payment.id,
        null,
        payment.amount,
        'Slot was taken by another booking',
        payment.currency,
      ),
    );
    refundService.enqueue(refund.id);

    const patient = await prisma.patient.findUnique({
      where: { id: payment.patientId },
      select: { userId: true },
    });
    if (patient) {
      void notify(
        patient.userId,
        'PAYMENT_REFUND_INITIATED',
        'Slot no longer available',
        'The slot you paid for was taken by another booking. Your payment is being refunded automatically.',
        { orderId, refundId: refund.id },
      ).catch((e: unknown) => logger.warn(`conflict refund notify failed: ${(e as Error).message}`));
    }
    logger.warn(`payment ${payment.id} lost the slot race; refund ${refund.id} queued`);
  } catch (e: unknown) {
    logger.error(`auto-refund of conflicted payment ${orderId} failed: ${(e as Error).message}`);
  }
}

async function scheduleReminders(appointmentId: string, userId: string, instant: Date) {
  const { reminderQueue } = await import('../jobs/queues');
  for (const offsetMinutes of [24 * 60, 60, 15]) {
    const delay = instant.getTime() - offsetMinutes * 60 * 1000 - Date.now();
    if (delay <= 0) continue;
    // Fire-and-forget (§50.3): the queue add must never block the booking
    // response — if Redis is unreachable, BullMQ retries on its own and the
    // failure is logged instead of hanging the request.
    reminderQueue
      .add(
        'remind',
        { appointmentId, userId, offset: offsetMinutes },
        { delay, attempts: 3, backoff: { type: 'exponential', delay: 10000 } },
      )
      .catch((e: unknown) => logger.warn(`reminder enqueue failed: ${(e as Error).message}`));
  }
}

// Create the hold + payment order inside one transaction. The advisory lock
// serializes concurrent bookings for the same doctor/date so the availability
// read and the hold insert cannot interleave.
async function createHoldAndPayment(input: {
  doctorId: string;
  currency: string;
  patientId: string;
  dto: CreateAppointmentDto;
  payable: number;
  discount: number;
  couponId: string | null;
}) {
  const { doctorId, currency, patientId, dto, payable, discount, couponId } = input;
  return prisma.$transaction(async (tx) => {
    await lockDoctorDate(tx, doctorId, dto.appointmentDate);
    // Drop stale holds first so the partial unique index never blocks a slot
    // that is actually free again.
    await tx.appointmentHold.updateMany({
      where: {
        doctorId,
        appointmentDate: new Date(dto.appointmentDate),
        status: 'ACTIVE',
        holdExpiresAt: { lt: new Date() },
      },
      data: { status: 'EXPIRED' },
    });

    const slots = await availabilityService.getBookableSlots(
      doctorId,
      dto.appointmentDate,
      dto.consultationType,
      dto.clinicId,
      tx,
    );
    if (!slots.includes(dto.startTime)) throw Errors.slotUnavailable();

    const window = await availabilityService.resolveSlotWindow(
      doctorId,
      dto.appointmentDate,
      dto.startTime,
      dto.clinicId,
      tx,
    );

    const hold = await tx.appointmentHold.create({
      data: {
        doctorId,
        patientId,
        clinicId: dto.clinicId ?? null,
        appointmentDate: new Date(dto.appointmentDate),
        startTime: dto.startTime,
        endTime: window.endTime,
        timezone: window.timezone,
        consultationType: dto.consultationType,
        status: 'ACTIVE',
        holdExpiresAt: new Date(Date.now() + HOLD_TTL_MS),
        // Coupon context carried into the confirm transaction (§20.2/§29.2).
        couponId,
        discountAmount: discount,
        reason: dto.reason,
      },
    });

    const payment = await tx.payment.create({
      data: {
        patientId,
        doctorId,
        gateway: env.PAYMENT_GATEWAY,
        orderId: `ord_${hold.id}`,
        amount: payable,
        status: 'CREATED',
      },
    });

    return {
      holdId: hold.id,
      paymentId: payment.id,
      orderId: payment.orderId,
      holdExpiresAt: hold.holdExpiresAt,
      payable,
      currency,
      discount,
      couponId,
      reason: dto.reason,
    };
  });
}

export const appointmentService = {
  // ---------- CREATE BOOKING (hold + payment order) — §20.2 ----------

  async createBooking(patientId: string, userId: string, dto: CreateAppointmentDto) {
    // Full §20.1b checklist (doctor verified/active, date, type, patient, slot free).
    await validateBookingSlot({
      patientUserId: userId,
      doctorId: dto.doctorId,
      appointmentDate: dto.appointmentDate,
      startTime: dto.startTime,
      consultationType: dto.consultationType,
      clinicId: dto.clinicId,
    });

    const doctor = await prisma.doctor.findUnique({ where: { id: dto.doctorId } });
    if (!doctor) throw Errors.notFound('Doctor');

    // Server-side price (never trust client amounts, §1.3).
    const fee = doctor.consultationFee;
    let discount = 0;
    let couponId: string | null = null;
    if (dto.couponCode) {
      const c = await couponService.evaluate(dto.couponCode, patientId, doctor.id, fee);
      discount = c.discount;
      couponId = c.couponId;
    }
    const payable = Math.max(0, fee - discount);

    let order: Awaited<ReturnType<typeof createHoldAndPayment>>;
    try {
      order = await createHoldAndPayment({
        doctorId: doctor.id,
        currency: doctor.currency,
        patientId,
        dto,
        payable,
        discount,
        couponId,
      });
    } catch (e: unknown) {
      const err = e as { code?: string };
      if (err?.code === 'P2002' || err?.code === '23505') throw Errors.slotUnavailable();
      throw e;
    }

    // §31.1: the booking request was recorded (hold + payment order). Awaited so
    // the in-app notification exists before the 201 response (outside the tx).
    await notify(
      userId,
      'APPOINTMENT_CREATED',
      'Appointment requested',
      'Your appointment request was received. It will be confirmed once the payment completes.',
      {
        doctorId: doctor.id,
        orderId: order.orderId,
        appointmentDate: dto.appointmentDate,
        startTime: dto.startTime,
      },
    ).catch((e: unknown) => logger.warn(`APPOINTMENT_CREATED notify failed: ${(e as Error).message}`));
    return order;
  },

  // ---------- ATOMIC CONFIRMATION — §20.3 ----------

  async confirmAppointment(orderId: string, gatewayTxnId: string, gatewayPayload: unknown) {
    try {
      const appointment = await prisma.$transaction(async (tx) => {
        const payment = await tx.payment.findFirst({
          where: { OR: [{ orderId }, { gatewayOrderId: orderId }] },
        });
        if (!payment) throw Errors.notFound('Payment');
        if (payment.status === 'SUCCESS') return payment.appointmentId; // idempotent
        if (payment.status !== 'CREATED' && payment.status !== 'PENDING') throw Errors.paymentFailed();

        const holdId = payment.orderId.replace('ord_', '');
        const hold = await tx.appointmentHold.findUnique({ where: { id: holdId } });
        if (!hold || hold.status !== 'ACTIVE' || hold.holdExpiresAt < new Date()) {
          await tx.payment.update({ where: { id: payment.id }, data: { status: 'FAILED' } });
          throw Errors.slotUnavailable();
        }

        // Insert appointment — the partial unique index (§10.2) is the final
        // double-booking authority; concurrent requests raise 23505 below.
        const created = await tx.appointment.create({
          data: {
            patientId: payment.patientId,
            doctorId: payment.doctorId!,
            clinicId: hold.clinicId,
            appointmentDate: hold.appointmentDate,
            startTime: hold.startTime,
            endTime: hold.endTime,
            timezone: hold.timezone,
            consultationType: hold.consultationType,
            status: 'CONFIRMED',
            reason: hold.reason,
            // Gross fee, discount and coupon are carried over from the hold so
            // the appointment is fully auditable (§20.3/§29.2).
            fee: payment.amount + hold.discountAmount,
            discountAmount: hold.discountAmount,
            payableAmount: payment.amount,
            currency: payment.currency,
            couponId: hold.couponId,
          },
        });

        // §29.2: redeem the coupon atomically inside the confirmation
        // transaction (conditional increment + unique redemption row). A
        // concurrent confirm loses the unique-index race and rolls this back.
        if (hold.couponId) {
          await couponService.redeem(
            tx,
            hold.couponId,
            payment.patientId,
            created.id,
            hold.discountAmount,
          );
        }

        await tx.payment.update({
          where: { id: payment.id },
          data: {
            status: 'SUCCESS',
            transactionId: gatewayTxnId,
            appointmentId: created.id,
            paidAt: new Date(),
            gatewayPayload: gatewayPayload as never,
          },
        });

        await tx.appointmentHold.update({ where: { id: hold.id }, data: { status: 'CONSUMED' } });

        // Doctor earning stored at payment time (§30 / doc §32 — never recalculated).
        const commissionPct = await getSetting<number>('platform_commission_pct', 10);
        const platformFee = Math.round((payment.amount * commissionPct) / 100);
        await tx.doctorEarning.create({
          data: {
            doctorId: payment.doctorId!,
            paymentId: payment.id,
            appointmentId: created.id,
            grossAmount: payment.amount,
            platformFee,
            doctorAmount: payment.amount - platformFee,
            currency: payment.currency,
            payoutStatus: 'PENDING',
          },
        });

        return created;
      });

      if (!appointment || typeof appointment === 'string') return appointment;

      // Post-commit side effects (§50.3 — keep the transaction short).
      const patientUser = await patientUserId(appointment.patientId);
      const docUser = await doctorUserId(appointment.doctorId);
      const instant = apptInstant(appointment);
      const channels = defaultChannels();
      await Promise.all([
        patientUser &&
          notify(
            patientUser,
            'APPOINTMENT_CONFIRMED',
            'Appointment confirmed',
            'Your appointment has been confirmed.',
            { appointmentId: appointment.id },
            channels,
          ),
        docUser &&
          notify(
            docUser,
            'APPOINTMENT_CONFIRMED',
            'New appointment',
            'A new appointment has been booked.',
            { appointmentId: appointment.id },
            channels,
          ),
        patientUser &&
          notify(
            patientUser,
            'PAYMENT_SUCCESS',
            'Payment successful',
            'Your payment was received and your appointment is confirmed.',
            { appointmentId: appointment.id },
            channels,
          ),
        scheduleReminders(appointment.id, patientUser ?? '', instant).catch((e: unknown) =>
          logger.warn(`scheduleReminders failed: ${(e as Error).message}`),
        ),
      ]);
      return appointment.id;
    } catch (e: unknown) {
      // PostgreSQL unique violation => slot taken by a concurrent request.
      const err = e as { code?: string };
      if (err?.code === 'P2002' || err?.code === '23505') {
        await refundSlotConflict(orderId);
        throw Errors.slotUnavailable();
      }
      throw e;
    }
  },

  // ---------- READS ----------

  async listForActor(
    actor: { userId: string; role: string; profileId?: string },
    status?: string,
    page = 1,
    limit = 20,
  ): Promise<{ data: unknown[]; total: number }> {
    const empty = { data: [] as unknown[], total: 0 };
    const pagination = { skip: (page - 1) * limit, take: limit };
    if (status && !APPOINTMENT_STATUSES.has(status)) {
      throw Errors.validation([{ path: ['status'], message: 'Unknown appointment status' }]);
    }
    const statusFilter = status ? { status: status as never } : {};

    if (actor.role === 'PATIENT') {
      if (!actor.profileId) return empty;
      const where = { patientId: actor.profileId, ...statusFilter };
      const [data, total] = await prisma.$transaction([
        prisma.appointment.findMany({
          where,
          orderBy: [{ appointmentDate: 'desc' }, { startTime: 'desc' }],
          ...pagination,
          include: {
            doctor: { select: { id: true, fullName: true, clinicName: true } },
            clinic: { select: { id: true, name: true, city: true } },
            payment: { select: { id: true, status: true, amount: true } },
          },
        }),
        prisma.appointment.count({ where }),
      ]);
      return { data, total };
    }
    if (actor.role === 'DOCTOR') {
      if (!actor.profileId) return empty;
      const where = { doctorId: actor.profileId, ...statusFilter };
      const [data, total] = await prisma.$transaction([
        prisma.appointment.findMany({
          where,
          orderBy: [{ appointmentDate: 'desc' }, { startTime: 'desc' }],
          ...pagination,
          include: {
            patient: { select: { id: true, fullName: true } },
            clinic: { select: { id: true, name: true, city: true } },
            payment: { select: { id: true, status: true, amount: true } },
          },
        }),
        prisma.appointment.count({ where }),
      ]);
      return { data, total };
    }
    throw Errors.forbidden();
  },

  // ---------- CANCEL — §23.1 ----------

  async cancel(
    actor: { userId: string; role: string; profileId?: string },
    appointmentId: string,
    reason: string,
  ) {
    const appt = await prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: { payment: true },
    });
    if (!appt) throw Errors.notFound('Appointment');

    const toStatus =
      actor.role === 'DOCTOR'
        ? 'CANCELLED_BY_DOCTOR'
        : actor.role === 'ADMIN'
          ? 'CANCELLED_BY_ADMIN'
          : 'CANCELLED_BY_PATIENT';
    assertTransition(appt.status, toStatus);

    const hoursToAppt = (apptInstant(appt).getTime() - Date.now()) / 36e5;
    if (actor.role === 'PATIENT' && hoursToAppt < 0) {
      throw new AppError(409, 'CANCELLATION_NOT_ALLOWED', 'Appointment already started');
    }

    const cancelWindowHrs = await getSetting<number>('cancellation_window_hours', 12);
    if (actor.role === 'PATIENT' && hoursToAppt < cancelWindowHrs) {
      throw new AppError(
        409,
        'CANCELLATION_NOT_ALLOWED',
        `Cancellations are only allowed up to ${cancelWindowHrs} hours before the appointment`,
      );
    }

    const { updated, refund } = await prisma.$transaction(async (tx) => {
      const row = await tx.appointment.update({
        where: { id: appointmentId },
        data: {
          status: toStatus,
          cancellationReason: reason,
          cancelledBy: actor.userId,
          cancelledAt: new Date(),
        },
      });

      let created: Awaited<ReturnType<typeof refundService.createRefund>> | null = null;
      if (appt.payment?.status === 'SUCCESS') {
        const policy = await getSetting<{ hours24: number; hours12: number }>('refund_policy', {
          hours24: 100,
          hours12: 50,
        });
        const refundAmount = calculateRefundSafe(policy, appt.payment.amount, hoursToAppt);
        if (refundAmount > 0) {
          created = await refundService.createRefund(
            tx,
            appt.payment.id,
            appointmentId,
            refundAmount,
            reason,
            appt.currency,
          );
        }
      }
      // Slot implicitly released: the partial unique index excludes cancelled statuses.
      return { updated: row, refund: created };
    });

    // Dispatch the refund to the gateway job AFTER commit (§31 / §50.3):
    // fire-and-forget — Redis being down must never block the cancellation.
    if (refund) refundService.enqueue(refund.id);

    // Notify both parties (§31 / §38.2 cancellation checklist).
    const [patientUser, docUser] = await Promise.all([
      patientUserId(appt.patientId),
      doctorUserId(appt.doctorId),
    ]);
    const message = `Your appointment was cancelled.${reason ? ` Reason: ${reason}` : ''}`;
    // notify() only awaits the DB writes — the queue dispatch inside it is
    // already fire-and-forget — so awaiting here never blocks on Redis.
    await Promise.all(
      [patientUser, docUser]
        .filter((uid): uid is string => !!uid)
        .map((uid) =>
          notify(uid, 'APPOINTMENT_CANCELLED', 'Appointment cancelled', message, { appointmentId }).catch(
            (e: unknown) => logger.warn(`cancel notify failed: ${(e as Error).message}`),
          ),
        ),
    );

    return updated;
  },

  // ---------- RESCHEDULE — §23.2 (reserve new BEFORE releasing old) ----------

  async reschedule(patientId: string, appointmentId: string, newDate: string, newStart: string) {
    const appt = await prisma.appointment.findUnique({ where: { id: appointmentId } });
    if (!appt) throw Errors.notFound('Appointment');
    if (appt.patientId !== patientId) throw Errors.forbidden();
    assertTransition(appt.status, 'RESCHEDULED');

    const created = await performReschedule(appt, newDate, newStart);
    notifyReschedule(
      appt.patientId,
      appt.doctorId,
      created.id,
      'Your appointment has been rescheduled.',
    );
    return created;
  },

  // ---------- DOCTOR RESCHEDULE — doc §2.2 ("reschedule according to policy") ----------

  async doctorReschedule(
    doctorProfileId: string,
    appointmentId: string,
    newDate: string,
    newStart: string,
  ) {
    const appt = await prisma.appointment.findUnique({ where: { id: appointmentId } });
    if (!appt || appt.doctorId !== doctorProfileId) throw Errors.forbidden();
    assertTransition(appt.status, 'RESCHEDULED');

    const created = await performReschedule(appt, newDate, newStart);
    notifyReschedule(
      appt.patientId,
      appt.doctorId,
      created.id,
      'Your appointment was rescheduled by your doctor.',
    );
    return created;
  },

  // ---------- ADMIN RESCHEDULE (§32.2 / §49) — same rules, no ownership check ----------

  async adminReschedule(
    adminId: string,
    appointmentId: string,
    newDate: string,
    newStart: string,
  ) {
    const appt = await prisma.appointment.findUnique({ where: { id: appointmentId } });
    if (!appt) throw Errors.notFound('Appointment');
    assertTransition(appt.status, 'RESCHEDULED');
    void adminId; // audit log is written by the admin controller

    const created = await performReschedule(appt, newDate, newStart);
    notifyReschedule(
      appt.patientId,
      appt.doctorId,
      created.id,
      'Your appointment was rescheduled by our support team.',
    );
    return created;
  },

  // ---------- COMPLETE — §24.2 ----------

  async complete(doctorProfileId: string, appointmentId: string, notes?: string) {
    const appt = await prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: {
        doctor: { select: { fullName: true } },
        patient: { select: { fullName: true } },
      },
    });
    if (!appt || appt.doctorId !== doctorProfileId) throw Errors.forbidden();
    assertTransition(appt.status, 'COMPLETED');

    const autoRecord = await getSetting<boolean>('auto_create_medical_record', false);
    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.appointment.update({
        where: { id: appointmentId },
        data: { status: 'COMPLETED', completedAt: new Date(), notes: notes ?? appt.notes },
      });
      if (autoRecord) {
        const existing = await tx.medicalRecord.findFirst({ where: { appointmentId } });
        if (!existing) {
          await tx.medicalRecord.create({
            data: {
              patientId: appt.patientId,
              doctorId: appt.doctorId,
              appointmentId,
              type: 'CONSULTATION',
              title: `Consultation - ${appt.doctor.fullName}`,
              notes: notes ?? appt.notes ?? `Consultation with ${appt.patient.fullName}`,
            },
          });
        }
      }
      return row;
    });

    const patientUser = await patientUserId(appt.patientId);
    if (patientUser) {
      void notify(
        patientUser,
        'APPOINTMENT_COMPLETED',
        'Appointment completed',
        'Your appointment has been completed. You can now leave a review.',
        { appointmentId },
      ).catch(() => undefined);
    }
    return updated;
  },

  // ---------- NO-SHOW — §24.3 ----------

  async markNoShow(doctorProfileId: string, appointmentId: string) {
    const appt = await prisma.appointment.findUnique({ where: { id: appointmentId } });
    if (!appt || appt.doctorId !== doctorProfileId) throw Errors.forbidden();
    assertTransition(appt.status, 'NO_SHOW');
    // Allowed only after the appointment end + grace period.
    const endInstant = apptInstant(appt).getTime() + 15 * 60 * 1000;
    if (Date.now() < endInstant) {
      throw new AppError(409, 'NOT_YET_NO_SHOW', 'No-show can only be marked after the slot ends');
    }
    return prisma.appointment.update({
      where: { id: appointmentId },
      data: { status: 'NO_SHOW' },
    });
  },

  // ---------- VIDEO SESSION — §24.1 ----------

  async createSession(doctorProfileId: string, appointmentId: string) {
    const appt = await prisma.appointment.findUnique({ where: { id: appointmentId } });
    if (!appt || appt.doctorId !== doctorProfileId) throw Errors.forbidden();
    if (appt.status !== 'CONFIRMED') throw Errors.invalidTransition();
    if (appt.consultationType !== 'VIDEO') {
      throw new AppError(422, 'NOT_VIDEO_APPOINTMENT', 'Appointment is not a video consultation');
    }
    const generated = appt.meetingUrl
      ? {
          provider: env.VIDEO_PROVIDER,
          roomName: videoRoomName(appt.id),
          meetingUrl: appt.meetingUrl,
          expiresAt: new Date(
            apptInstant(appt).getTime() + env.VIDEO_MEETING_TTL_MINUTES * 60 * 1000,
          ),
        }
      : buildVideoMeeting({ appointmentId: appt.id, startsAt: apptInstant(appt) });

    const doctor = await prisma.doctor.findUnique({
      where: { id: appt.doctorId },
      select: { fullName: true },
    });
    const updated = appt.meetingUrl
      ? appt
      : await prisma.appointment.update({
          where: { id: appointmentId },
          data: { meetingUrl: generated.meetingUrl },
        });

    return {
      appointment: updated,
      meeting: {
        ...generated,
        token: createVideoToken(generated, {
          name: doctor?.fullName ?? 'Doctor',
          moderator: true,
        }),
      },
    };
  },

  async joinWindow(
    appt: {
      id?: string;
      appointmentDate: Date;
      startTime: string;
      timezone: string;
      status: string;
      meetingUrl: string | null;
    },
    participant?: { name: string; email?: string; moderator?: boolean },
  ) {
    if (appt.status !== 'CONFIRMED') throw Errors.invalidTransition();
    const start = apptInstant(appt);
    const joinFrom = new Date(start.getTime() - 10 * 60 * 1000);
    const joinUntil = new Date(start.getTime() + 30 * 60 * 1000);
    if (Date.now() < joinFrom.getTime() || Date.now() > joinUntil.getTime()) {
      throw new AppError(403, 'JOIN_WINDOW_CLOSED', 'Join window is not active');
    }
    if (!appt.meetingUrl) return { meetingUrl: null };

    const meeting = {
      provider: env.VIDEO_PROVIDER,
      roomName: videoRoomName(appt.id ?? appt.meetingUrl),
      meetingUrl: appt.meetingUrl,
      expiresAt: new Date(start.getTime() + env.VIDEO_MEETING_TTL_MINUTES * 60 * 1000),
    };
    return {
      ...meeting,
      token: participant ? createVideoToken(meeting, participant) : undefined,
    };
  },
};

// ---------- Shared reschedule core (§23.2) ----------
// Reserving the new slot happens FIRST; the old row is only flipped to
// RESCHEDULED inside the same transaction, so a failure keeps the old
// appointment CONFIRMED (reserve-then-release).
interface RescheduleSubject {
  id: string;
  patientId: string;
  doctorId: string;
  clinicId: string | null;
  timezone: string;
  consultationType: ConsultationType;
  fee: number;
  payableAmount: number;
  currency: string;
  couponId: string | null;
}

async function performReschedule(appt: RescheduleSubject, newDate: string, newStart: string) {
  try {
    return await prisma.$transaction(async (tx) => {
      await lockDoctorDate(tx, appt.doctorId, newDate);

      const slots = await availabilityService.getBookableSlots(
        appt.doctorId,
        newDate,
        appt.consultationType,
        appt.clinicId ?? undefined,
        tx,
      );
      if (!slots.includes(newStart)) throw Errors.slotUnavailable();

      const window = await availabilityService.resolveSlotWindow(
        appt.doctorId,
        newDate,
        newStart,
        appt.clinicId ?? undefined,
        tx,
      );

      // 1. Create the NEW appointment first (unique index protects the new slot).
      const row = await tx.appointment.create({
        data: {
          patientId: appt.patientId,
          doctorId: appt.doctorId,
          clinicId: appt.clinicId,
          appointmentDate: new Date(newDate),
          startTime: newStart,
          endTime: window.endTime,
          timezone: window.timezone,
          consultationType: appt.consultationType,
          status: 'CONFIRMED',
          fee: appt.fee,
          payableAmount: appt.payableAmount,
          currency: appt.currency,
          couponId: appt.couponId,
          rescheduledFromId: appt.id,
        },
      });
      // 2. Only after the new slot is secured, mark the old one RESCHEDULED
      //    (which frees the old slot in the partial unique index).
      await tx.appointment.update({
        where: { id: appt.id },
        data: { status: 'RESCHEDULED' },
      });
      return row;
    });
  } catch (e: unknown) {
    const err = e as { code?: string };
    if (err?.code === 'P2002' || err?.code === '23505') throw Errors.slotUnavailable();
    throw e;
  }
}

function notifyReschedule(
  patientId: string,
  doctorId: string,
  appointmentId: string,
  message: string,
) {
  void Promise.all([patientUserId(patientId), doctorUserId(doctorId)])
    .then(([patientUser, doctorUser]) =>
      Promise.all(
        [patientUser, doctorUser]
          .filter((uid): uid is string => !!uid)
          .map((uid) =>
            notify(uid, 'APPOINTMENT_RESCHEDULED', 'Appointment rescheduled', message, {
              appointmentId,
            }),
          ),
      ),
    )
    .catch((e: unknown) => logger.warn(`reschedule notify failed: ${(e as Error).message}`));
}

// Local wrapper to keep the import surface tidy.
function calculateRefundSafe(
  policy: { hours24: number; hours12: number },
  amount: number,
  hoursToAppt: number,
) {
  if (hoursToAppt >= 24) return Math.round((amount * policy.hours24) / 100);
  if (hoursToAppt >= 12) return Math.round((amount * policy.hours12) / 100);
  return 0;
}

export type TransactionClient = Prisma.TransactionClient;
