import { z } from 'zod';

export const updateDoctorSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  profilePhoto: z.string().url().max(2048).optional(),
  registrationNumber: z.string().min(3).max(60).optional(),
  qualification: z.string().min(2).max(255).optional(),
  experienceYears: z.coerce.number().int().min(0).max(80).optional(),
  bio: z.string().max(2000).optional(),
  languages: z.array(z.string().min(1).max(50)).max(20).optional(),
  consultationFee: z.coerce.number().int().min(0).optional(),
  currency: z.string().length(3).optional(),
  clinicName: z.string().max(150).optional(),
  clinicAddress: z.string().max(255).optional(),
  clinicLat: z.coerce.number().min(-90).max(90).optional(),
  clinicLng: z.coerce.number().min(-180).max(180).optional(),
  payoutFundAccountId: z.string().min(1).max(64).optional(),
  consultationTypes: z
    .array(z.enum(['IN_PERSON', 'VIDEO', 'PHONE', 'HOME_VISIT', 'EMERGENCY', 'FOLLOW_UP']))
    .min(1)
    .optional(),
  specializationIds: z.array(z.string().uuid()).max(10).optional(),
});

export const doctorDocumentSchema = z.object({
  type: z.enum(['CERTIFICATE', 'ID_PROOF', 'LICENSE']),
});

export const rejectDoctorSchema = z.object({
  reason: z.string().min(3).max(500),
});
