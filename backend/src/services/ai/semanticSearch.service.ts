import type { Prisma } from '@prisma/client';
import { env } from '../../config/env';
import { logger } from '../../config/logger';
import { prisma } from '../../config/prisma';
import { Errors } from '../../utils/errors';
import { isValidDateOnly } from '../../utils/date';
import { availabilityService } from '../availability.service';
import {
  buildDoctorWhere,
  DOCTOR_PUBLIC_SELECT,
  searchService,
  type DoctorSearchInput,
} from '../search.service';
import { AiUnavailableError, embedQuery, isAiReady } from './embedding.service';
import { getDoctorEmbedding, getDoctorEmbeddings } from './semanticIndex.service';

type CandidateDoctor = Prisma.DoctorGetPayload<{ select: typeof DOCTOR_PUBLIC_SELECT }>;

export type SemanticSearchInput = Omit<DoctorSearchInput, 'search'> & {
  q: string;
  page: number;
  limit: number;
};

export interface SemanticMeta {
  semantic: boolean;
  fallback: boolean;
  model: string | null;
  tookMs: number;
}

export interface SemanticSearchResult {
  data: unknown[];
  total: number;
  meta: SemanticMeta;
}

export interface SimilarDoctorsResult {
  data: unknown[];
  meta: { semantic: boolean; model: string | null };
}

const MAX_CANDIDATES = 2_000;

function filtersOf(input: SemanticSearchInput) {
  return {
    specialization: input.specialization,
    location: input.location,
    language: input.language,
    minExperience: input.minExperience,
    maxFee: input.maxFee,
    minRating: input.minRating,
    consultationType: input.consultationType,
    clinicId: input.clinicId,
    date: input.date,
    availableOnly: input.availableOnly,
    sort: input.sort,
  };
}

export function cosineSimilarity(a: number[], b: number[]) {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let index = 0; index < a.length; index += 1) {
    dot += a[index] * b[index];
    normA += a[index] * a[index];
    normB += b[index] * b[index];
  }
  if (!normA || !normB) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function tokenize(value: string) {
  return value
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 2);
}

function lexicalScore(tokens: string[], doctor: CandidateDoctor) {
  if (!tokens.length) return 0;
  const specialties = doctor.specializations
    .map((entry) => entry.specialization?.name)
    .filter(Boolean);
  const text = [
    doctor.fullName,
    doctor.qualification,
    doctor.clinicName,
    doctor.clinicAddress,
    ...doctor.languages,
    ...specialties,
    ...doctor.consultationTypes,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  const hits = tokens.filter((token) => text.includes(token)).length;
  return hits / tokens.length;
}

async function keywordFallback(
  input: SemanticSearchInput,
  startedAt: number,
): Promise<SemanticSearchResult> {
  const { data, total } = await searchService.searchDoctors({
    ...filtersOf(input),
    search: input.q,
    page: input.page,
    limit: input.limit,
  });
  return {
    data,
    total,
    meta: {
      semantic: false,
      fallback: true,
      model: null,
      tookMs: Date.now() - startedAt,
    },
  };
}

async function filterByAvailability(
  ranked: Array<{ doctor: CandidateDoctor; score: number }>,
  input: SemanticSearchInput,
) {
  if (!input.availableOnly) return ranked;
  const date = input.date ?? new Date().toISOString().slice(0, 10);

  const available: Array<{ doctor: CandidateDoctor; score: number }> = [];
  for (const candidate of ranked) {
    try {
      const slots = await availabilityService.getBookableSlots(
        candidate.doctor.id,
        date,
        input.consultationType ?? 'IN_PERSON',
        input.clinicId,
      );
      if (slots.length) available.push(candidate);
    } catch {
      continue;
    }
  }
  return available;
}

export async function semanticSearch(input: SemanticSearchInput): Promise<SemanticSearchResult> {
  const startedAt = Date.now();
  if (input.date && !isValidDateOnly(input.date)) {
    throw Errors.validation([{ path: ['date'], message: 'Expected a valid YYYY-MM-DD date' }]);
  }

  if (!isAiReady()) return keywordFallback(input, startedAt);

  try {
    const queryEmbedding = await embedQuery(input.q);
    const candidates = await prisma.doctor.findMany({
      where: buildDoctorWhere({ ...filtersOf(input), search: undefined }),
      select: DOCTOR_PUBLIC_SELECT,
      take: MAX_CANDIDATES,
    });

    if (!candidates.length) {
      return {
        data: [],
        total: 0,
        meta: {
          semantic: true,
          fallback: false,
          model: env.AI_EMBEDDING_MODEL,
          tookMs: Date.now() - startedAt,
        },
      };
    }

    const vectors = await getDoctorEmbeddings(candidates.map((doctor) => doctor.id));
    const queryTokens = tokenize(input.q);
    const scored = candidates.flatMap((doctor) => {
      const vector = vectors.get(doctor.id);
      if (!vector || vector.embedding.length !== queryEmbedding.length) return [];

      const semantic = (cosineSimilarity(queryEmbedding, vector.embedding) + 1) / 2;
      const lexical = lexicalScore(queryTokens, doctor);
      const rating = Number(doctor.ratingAvg ?? 0) / 5;
      const experience = Math.min((doctor.experienceYears ?? 0) / 20, 1);
      const score =
        0.65 * semantic + 0.2 * lexical + 0.1 * rating + 0.05 * experience;

      return [{ doctor, score }];
    });

    if (!scored.length) return keywordFallback(input, startedAt);

    scored.sort(
      (left, right) =>
        right.score - left.score ||
        Number(right.doctor.ratingAvg ?? 0) - Number(left.doctor.ratingAvg ?? 0),
    );

    const ranked = await filterByAvailability(scored, input);
    const start = (input.page - 1) * input.limit;
    const data = ranked.slice(start, start + input.limit).map((entry) => entry.doctor);

    return {
      data,
      total: ranked.length,
      meta: {
        semantic: true,
        fallback: false,
        model: env.AI_EMBEDDING_MODEL,
        tookMs: Date.now() - startedAt,
      },
    };
  } catch (error) {
    if (error instanceof AiUnavailableError) {
      logger.debug(`Semantic search fallback: ${error.message}`);
    } else {
      logger.warn(`Semantic search fallback: ${(error as Error).message}`);
    }
    return keywordFallback(input, startedAt);
  }
}

export async function similarDoctors(
  doctorId: string,
  limit: number,
): Promise<SimilarDoctorsResult> {
  const source = await prisma.doctor.findUnique({
    where: { id: doctorId },
    select: { id: true, isActive: true, deletedAt: true, verificationStatus: true },
  });
  if (!source || source.deletedAt || !source.isActive || source.verificationStatus !== 'VERIFIED') {
    return { data: [], meta: { semantic: false, model: null } };
  }

  const sourceVector = await getDoctorEmbedding(doctorId);
  if (sourceVector) {
    const candidates = await prisma.doctor.findMany({
      where: {
        deletedAt: null,
        isActive: true,
        verificationStatus: 'VERIFIED',
        id: { not: doctorId },
      },
      select: DOCTOR_PUBLIC_SELECT,
      take: MAX_CANDIDATES,
    });
    const vectors = await getDoctorEmbeddings(candidates.map((doctor) => doctor.id));
    const scored = candidates.flatMap((doctor) => {
      const vector = vectors.get(doctor.id);
      if (!vector || vector.embedding.length !== sourceVector.embedding.length) return [];

      const semantic = (cosineSimilarity(sourceVector.embedding, vector.embedding) + 1) / 2;
      const rating = Number(doctor.ratingAvg ?? 0) / 5;
      const experience = Math.min((doctor.experienceYears ?? 0) / 20, 1);
      return [{ doctor, score: 0.85 * semantic + 0.1 * rating + 0.05 * experience }];
    });

    if (scored.length) {
      scored.sort(
        (left, right) =>
          right.score - left.score ||
          Number(right.doctor.ratingAvg ?? 0) - Number(left.doctor.ratingAvg ?? 0),
      );
      return {
        data: scored.slice(0, limit).map((entry) => entry.doctor),
        meta: { semantic: true, model: sourceVector.model },
      };
    }
  }

  const specializations = await prisma.doctorSpecialization.findMany({
    where: { doctorId },
    select: { specializationId: true },
  });
  if (!specializations.length) return { data: [], meta: { semantic: false, model: null } };

  const data = await prisma.doctor.findMany({
    where: {
      deletedAt: null,
      isActive: true,
      verificationStatus: 'VERIFIED',
      id: { not: doctorId },
      specializations: {
        some: { specializationId: { in: specializations.map((entry) => entry.specializationId) } },
      },
    },
    orderBy: { ratingAvg: 'desc' },
    take: limit,
    select: DOCTOR_PUBLIC_SELECT,
  });

  return { data, meta: { semantic: false, model: null } };
}
