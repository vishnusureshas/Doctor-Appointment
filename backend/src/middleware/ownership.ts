import type { RequestHandler } from 'express';
import { prisma } from '../config/prisma';
import { Errors } from '../utils/errors';
import type { Prisma } from '@prisma/client';

export const appointmentAccessInclude = {
  doctor: { select: { id: true, fullName: true, clinicName: true } },
  clinic: { select: { id: true, name: true, address: true, city: true, timezone: true } },
  patient: { select: { id: true, fullName: true, gender: true } },
  payment: { select: { id: true, status: true, amount: true, currency: true } },
  prescription: { select: { id: true, isPublished: true } },
  review: { select: { id: true, rating: true, comment: true } },
  refunds: {
    select: { id: true, status: true, amount: true, currency: true, requestedAt: true },
    orderBy: { requestedAt: 'desc' as const },
  },
} as const;

export type AppointmentWithAccess = Prisma.AppointmentGetPayload<{
  include: typeof appointmentAccessInclude;
}>;

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      appointment?: AppointmentWithAccess;
    }
  }
}

// Ensures a patient/doctor can only access their own appointment. The detail
// payload includes just enough read-only context for the patient detail page
// (payment/refund/prescription/review) without a second round-trip.
export const requireAppointmentAccess: RequestHandler = async (req, _res, next) => {
  try {
    const appointment = await prisma.appointment.findUnique({
      where: { id: req.params.id },
      include: appointmentAccessInclude,
    });
    if (!appointment) throw Errors.notFound('Appointment');

    const { role, profileId } = req.auth!;
    if (role === 'PATIENT' && appointment.patientId !== profileId) throw Errors.forbidden();
    if (role === 'DOCTOR' && appointment.doctorId !== profileId) throw Errors.forbidden();
    // admin access handled by permission middleware on admin routes

    req.appointment = appointment;
    next();
  } catch (e) {
    next(e);
  }
};
