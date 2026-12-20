import { createHash } from 'crypto';
import { env } from '../../config/env';
import { logger } from '../../config/logger';
import { prisma } from '../../config/prisma';
import { embedDocument, isAiReady } from './embedding.service';
import { invalidateSemanticIndex } from './semanticIndex.service';

export interface DoctorIndexSource {
  id: string;
  fullName: string;
  qualification: string;
  experienceYears: number;
  bio: string | null;
  languages: string[];
  consultationFee: number;
  currency: string;
  clinicName: string | null;
  clinicAddress: string | null;
  consultationTypes: string[];
  specializations: Array<{ specialization: { name: string } }>;
  clinics: Array<{ clinic: { name: string; city: string | null; address: string | null } }>;
}

export type IndexOutcome = 'indexed' | 'skipped' | 'disabled';

export function buildDoctorText(doctor: DoctorIndexSource) {
  const specializations = doctor.specializations
    .map((entry) => entry.specialization?.name)
    .filter(Boolean);
  const clinics = doctor.clinics
    .map((entry) => {
      const clinic = entry.clinic;
      if (!clinic) return null;
      return [clinic.name, clinic.city, clinic.address].filter(Boolean).join(', ');
    })
    .filter(Boolean);

  const parts = [
    `Doctor: ${doctor.fullName}`,
    `Qualification: ${doctor.qualification}`,
    `Experience: ${doctor.experienceYears} years`,
    doctor.bio ? `About: ${doctor.bio}` : null,
    specializations.length ? `Specializations: ${specializations.join(', ')}` : null,
    clinics.length ? `Clinics: ${clinics.join('; ')}` : null,
    doctor.clinicName ? `Primary clinic: ${doctor.clinicName}` : null,
    doctor.clinicAddress ? `Clinic address: ${doctor.clinicAddress}` : null,
    doctor.languages.length ? `Languages: ${doctor.languages.join(', ')}` : null,
    doctor.consultationTypes.length
      ? `Consultation types: ${doctor.consultationTypes.join(', ')}`
      : null,
    `Consultation fee: ${doctor.consultationFee} ${doctor.currency}`,
  ];

  return parts.filter(Boolean).join('\n');
}

export function hashDoctorText(text: string) {
  return createHash('sha256').update(text).digest('hex');
}

export async function indexDoctor(
  doctorId: string,
  options: { force?: boolean } = {},
): Promise<IndexOutcome> {
  if (!isAiReady()) return 'disabled';

  const doctor = await prisma.doctor.findUnique({
    where: { id: doctorId },
    include: {
      specializations: { include: { specialization: { select: { name: true } } } },
      clinics: { include: { clinic: { select: { name: true, city: true, address: true } } } },
    },
  });

  if (
    !doctor ||
    doctor.deletedAt ||
    !doctor.isActive ||
    doctor.verificationStatus !== 'VERIFIED'
  ) {
    return 'skipped';
  }

  const text = buildDoctorText(doctor);
  const contentHash = hashDoctorText(text);
  const existing = await prisma.doctorEmbedding.findUnique({ where: { doctorId } });

  if (
    !options.force &&
    existing &&
    existing.contentHash === contentHash &&
    existing.model === env.AI_EMBEDDING_MODEL &&
    existing.dimensions === env.AI_EMBEDDING_DIMENSIONS
  ) {
    return 'skipped';
  }

  const embedding = await embedDocument(text);

  await prisma.doctorEmbedding.upsert({
    where: { doctorId },
    create: {
      doctorId,
      model: env.AI_EMBEDDING_MODEL,
      dimensions: env.AI_EMBEDDING_DIMENSIONS,
      contentHash,
      embedding,
    },
    update: {
      model: env.AI_EMBEDDING_MODEL,
      dimensions: env.AI_EMBEDDING_DIMENSIONS,
      contentHash,
      embedding,
    },
  });

  invalidateSemanticIndex(doctorId);
  return 'indexed';
}

export interface IndexAllResult {
  indexed: number;
  skipped: number;
  failed: number;
  disabled: boolean;
}

export async function indexAllDoctors(options: { force?: boolean } = {}): Promise<IndexAllResult> {
  if (!isAiReady()) {
    return { indexed: 0, skipped: 0, failed: 0, disabled: true };
  }

  const doctors = await prisma.doctor.findMany({
    where: { deletedAt: null, isActive: true, verificationStatus: 'VERIFIED' },
    select: { id: true },
  });

  const result: IndexAllResult = { indexed: 0, skipped: 0, failed: 0, disabled: false };
  for (const doctor of doctors) {
    try {
      const outcome = await indexDoctor(doctor.id, options);
      if (outcome === 'indexed') result.indexed += 1;
      else result.skipped += 1;
    } catch (error) {
      result.failed += 1;
      logger.warn(`AI indexing failed for doctor ${doctor.id}: ${(error as Error).message}`);
    }
  }

  return result;
}
