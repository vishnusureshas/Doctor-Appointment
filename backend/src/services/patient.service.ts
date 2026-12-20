import { prisma } from '../config/prisma';
import { Errors } from '../utils/errors';
import { isValidDateOnly } from '../utils/date';
import type { z } from 'zod';
import type { updatePatientSchema } from '../validators/patient.schema';

type UpdatePatientInput = z.infer<typeof updatePatientSchema>;

export const patientService = {
  async getMe(patientId: string) {
    const patient = await prisma.patient.findUnique({ where: { id: patientId } });
    if (!patient) throw Errors.notFound('Patient');
    return patient;
  },

  updateMe(patientId: string, data: UpdatePatientInput) {
    const { dateOfBirth, ...rest } = data;
    if (!dateOfBirth) {
      return prisma.patient.update({ where: { id: patientId }, data: rest });
    }
    if (!isValidDateOnly(dateOfBirth)) {
      throw Errors.validation([
        { path: ['dateOfBirth'], message: 'Expected a valid YYYY-MM-DD date' },
      ]);
    }
    const parsed = new Date(`${dateOfBirth}T00:00:00.000Z`);
    return prisma.patient.update({
      where: { id: patientId },
      data: { ...rest, dateOfBirth: parsed },
    });
  },
};
