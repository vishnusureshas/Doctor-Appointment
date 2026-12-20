import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { availabilityService } from './availability.service';
import { cacheGet, cacheSet } from '../utils/cache';
import { Errors } from '../utils/errors';
import { isValidDateOnly } from '../utils/date';
import { createHash } from 'crypto';

// Doctor search (guide §39). Only VERIFIED + active + not soft-deleted doctors.
// Note: the guide's §39 gender filter is omitted — the Doctor model has no
// gender column (guide schema §5.5); add one before exposing that filter.

export interface DoctorSearchInput {
  search?: string;
  specialization?: string;
  location?: string;
  language?: string;
  minExperience?: number;
  maxFee?: number;
  minRating?: number;
  consultationType?: string;
  clinicId?: string;
  date?: string;
  availableOnly?: boolean;
  sort?: string;
  page: number;
  limit: number;
}

const SELECT = {
  id: true,
  fullName: true,
  profilePhoto: true,
  qualification: true,
  experienceYears: true,
  consultationFee: true,
  currency: true,
  ratingAvg: true,
  ratingCount: true,
  languages: true,
  clinicName: true,
  clinicAddress: true,
  consultationTypes: true,
  specializations: {
    select: { specialization: { select: { name: true, slug: true } } },
  },
  clinics: {
    select: {
      clinic: { select: { id: true, name: true, city: true, address: true, timezone: true } },
    },
  },
} as const;

export const DOCTOR_PUBLIC_SELECT = SELECT;

type DoctorFilterInput = Omit<DoctorSearchInput, 'page' | 'limit'>;

// Shared public-search filter builder. Deliberately excludes deleted,
// inactive, and unverified doctors; semantic search reuses it so both search
// paths enforce the same visibility rules.
export function buildDoctorWhere(f: DoctorFilterInput): Prisma.DoctorWhereInput {
  const where: Prisma.DoctorWhereInput = {
    deletedAt: null,
    isActive: true,
    verificationStatus: 'VERIFIED',
  };

  if (f.minExperience) where.experienceYears = { gte: f.minExperience };
  if (f.maxFee) where.consultationFee = { lte: f.maxFee };
  if (f.minRating) where.ratingAvg = { gte: f.minRating };
  if (f.language) where.languages = { has: f.language };
  if (f.consultationType) where.consultationTypes = { has: f.consultationType as never };
  if (f.location) {
    where.OR = [
      { clinicAddress: { contains: f.location, mode: 'insensitive' } },
      { clinicName: { contains: f.location, mode: 'insensitive' } },
      {
        clinics: {
          some: {
            clinic: {
              isActive: true,
              OR: [
                { name: { contains: f.location, mode: 'insensitive' } },
                { city: { contains: f.location, mode: 'insensitive' } },
                { address: { contains: f.location, mode: 'insensitive' } },
              ],
            },
          },
        },
      },
    ];
  }
  if (f.search) {
    where.AND = [
      ...(Array.isArray(where.AND) ? where.AND : []),
      {
        OR: [
          { fullName: { contains: f.search, mode: 'insensitive' } },
          { bio: { contains: f.search, mode: 'insensitive' } },
          { clinicName: { contains: f.search, mode: 'insensitive' } },
        ],
      },
    ];
  }
  if (f.specialization) {
    where.specializations = { some: { specialization: { slug: f.specialization } } };
  }
  if (f.clinicId) {
    where.clinics = { some: { clinicId: f.clinicId } };
  }

  return where;
}

function sortMap(sort?: string): Prisma.DoctorOrderByWithRelationInput {
  const allowed: Record<string, Prisma.DoctorOrderByWithRelationInput> = {
    fee_asc: { consultationFee: 'asc' },
    fee_desc: { consultationFee: 'desc' },
    rating_desc: { ratingAvg: 'desc' },
    experience_desc: { experienceYears: 'desc' },
    newest: { createdAt: 'desc' },
  };
  return sort && allowed[sort] ? allowed[sort] : { ratingAvg: 'desc' };
}

export const searchService = {
  async searchDoctors(f: DoctorSearchInput) {
    if (f.date && !isValidDateOnly(f.date)) {
      throw Errors.validation([{ path: ['date'], message: 'Expected a valid YYYY-MM-DD date' }]);
    }
    const where = buildDoctorWhere(f);
    const orderBy = sortMap(f.sort);

    // "availableOnly" filters using the Availability Engine before pagination
    // so `total` reflects only doctors with bookable slots (§39.2). When no
    // date is supplied it checks today (UTC).
    if (f.availableOnly) {
      const date = f.date ?? new Date().toISOString().slice(0, 10);
      const candidates = await prisma.doctor.findMany({
        where,
        orderBy,
        select: SELECT,
      });
      const filtered: typeof candidates = [];
      for (const d of candidates) {
        try {
          const slots = await availabilityService.getBookableSlots(
            d.id,
            date,
            f.consultationType ?? 'IN_PERSON',
            f.clinicId,
          );
          if (slots.length) filtered.push(d);
        } catch {
          // A single doctor's schedule error must not break public search.
          continue;
        }
      }
      const start = (f.page - 1) * f.limit;
      return {
        data: filtered.slice(start, start + f.limit) as unknown[],
        total: filtered.length,
      };
    }

    // Short-TTL cache keyed on the normalized filter hash (guide §42.3).
    const cacheKey = `doctors:search:${createHash('sha1')
      .update(JSON.stringify({ where, orderBy, page: f.page, limit: f.limit }))
      .digest('hex')}`;
    const cached = await cacheGet<{ data: unknown[]; total: number }>(cacheKey);
    if (cached) return cached;

    const [data, total] = await prisma.$transaction([
      prisma.doctor.findMany({
        where,
        orderBy,
        skip: (f.page - 1) * f.limit,
        take: f.limit,
        select: SELECT,
      }),
      prisma.doctor.count({ where }),
    ]);

    const result = { data: data as unknown[], total };
    await cacheSet(cacheKey, result, 60);
    return result;
  },

  // Public doctor profile (guide §39 / §49) — only VERIFIED + active doctors.
  async getDoctorProfile(id: string) {
    const doctor = await prisma.doctor.findUnique({
      where: { id },
      select: {
        ...SELECT,
        bio: true,
        createdAt: true,
        deletedAt: true,
        isActive: true,
        verificationStatus: true,
      },
    });
    if (!doctor || doctor.deletedAt !== null || !doctor.isActive) return null;
    if (doctor.verificationStatus !== 'VERIFIED') return null;
    const { deletedAt: _d, isActive: _a, verificationStatus: _v, ...profile } = doctor;
    return profile;
  },
};
