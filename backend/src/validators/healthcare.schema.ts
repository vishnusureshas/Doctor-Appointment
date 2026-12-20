import { z } from 'zod';
import { DATE_ONLY_PATTERN, isValidDateOnly } from '../utils/date';

const dateOnlySchema = z
  .string()
  .regex(DATE_ONLY_PATTERN)
  .refine(isValidDateOnly, 'Expected a valid YYYY-MM-DD date');

export const prescriptionItemSchema = z.object({
  medicineName: z.string().min(1).max(200),
  dosage: z.string().max(200).optional(),
  frequency: z.string().max(200).optional(),
  duration: z.string().max(200).optional(),
  route: z.string().max(100).optional(),
  instructions: z.string().max(500).optional(),
});

export const createPrescriptionSchema = z.object({
  appointmentId: z.string().uuid(),
  diagnosis: z.string().max(1000).optional(),
  instructions: z.string().max(2000).optional(),
  followUpDate: dateOnlySchema.optional(),
  items: z.array(prescriptionItemSchema).min(1).max(50),
});

export const updatePrescriptionSchema = z.object({
  diagnosis: z.string().max(1000).optional(),
  instructions: z.string().max(2000).optional(),
  followUpDate: dateOnlySchema.optional(),
  items: z.array(prescriptionItemSchema).min(1).max(50).optional(),
});

export const createMedicalRecordSchema = z.object({
  // Patients may only upload their own lab reports / medical documents.
  type: z.enum(['LAB_REPORT', 'MEDICAL_DOCUMENT']),
  title: z.string().min(1).max(255),
  notes: z.string().max(2000).optional(),
  appointmentId: z.string().uuid().optional(),
});

export const createReviewSchema = z.object({
  appointmentId: z.string().uuid(),
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().max(1000).optional(),
});

export const updateReviewSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5).optional(),
  comment: z.string().max(1000).optional(),
});

export const reportReviewSchema = z.object({
  reason: z.string().min(3).max(500),
});

export const moderateReviewSchema = z.object({
  status: z.enum(['VISIBLE', 'HIDDEN', 'REMOVED']),
});

export const replyReviewSchema = z.object({
  reply: z.string().min(1).max(1000),
});

export const createComplaintSchema = z.object({
  appointmentId: z.string().uuid().optional(),
  subject: z.string().min(3).max(200),
  description: z.string().min(10).max(4000),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional(),
});

export const updateComplaintSchema = z.object({
  status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'REJECTED']).optional(),
  assignedAdmin: z.string().uuid().optional(),
  resolution: z.string().max(2000).optional(),
});
