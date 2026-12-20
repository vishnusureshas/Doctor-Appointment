import { prisma } from '../config/prisma';
import { AppError, Errors } from '../utils/errors';
import { availabilityService } from '../services/availability.service';
import { isValidDateOnly } from './date';

// Booking slot validation checklist (guide §20.1b / doc §17).

export async function validateBookingSlot(dto: {
  patientUserId: string;
  doctorId: string;
  appointmentDate: string;
  startTime: string;
  consultationType: string;
  clinicId?: string;
}) {
  const doctor = await prisma.doctor.findUnique({ where: { id: dto.doctorId } });
  if (!doctor || doctor.deletedAt) throw Errors.notFound('Doctor'); // 1
  if (doctor.verificationStatus !== 'VERIFIED') throw Errors.doctorNotVerified(); // 2
  if (!doctor.isActive) throw Errors.forbidden(); // 3
  if (!isValidDateOnly(dto.appointmentDate)) {
    throw Errors.validation([{ path: ['appointmentDate'], message: 'Expected a valid YYYY-MM-DD date' }]);
  } // 4
  const dayStart = new Date(`${dto.appointmentDate}T00:00:00Z`);
  const todayUtc = new Date();
  todayUtc.setUTCHours(0, 0, 0, 0);
  if (dayStart < todayUtc) {
    throw new AppError(422, 'INVALID_DATE', 'Date is in the past');
  } // 5
  if (!doctor.consultationTypes.includes(dto.consultationType as never)) {
    throw new AppError(422, 'CONSULTATION_TYPE_UNSUPPORTED', 'Unsupported consultation type');
  } // 11

  const patient = await prisma.user.findUnique({ where: { id: dto.patientUserId } });
  if (!patient || patient.status !== 'ACTIVE') {
    throw Errors.forbidden();
  } // 12

  // 6,7,8,9,10 handled by the Availability Engine (schedule/leave/block/hold/booked/expired)
  const slots = await availabilityService.getBookableSlots(
    dto.doctorId,
    dto.appointmentDate,
    dto.consultationType,
    dto.clinicId,
  );
  if (!slots.includes(dto.startTime)) throw Errors.slotUnavailable();

  return doctor;
}
