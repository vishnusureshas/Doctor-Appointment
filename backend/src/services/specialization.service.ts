import { prisma } from '../config/prisma';
import { Errors } from '../utils/errors';
import { cacheGet, cacheSet, cacheDel } from '../utils/cache';
import type { z } from 'zod';
import type {
  createSpecializationSchema,
  updateSpecializationSchema,
} from '../validators/specialization.schema';

type CreateInput = z.infer<typeof createSpecializationSchema>;
type UpdateInput = z.infer<typeof updateSpecializationSchema>;

const slugify = (name: string) =>
  name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

type SpecListItem = { id: string; name: string; slug: string; icon: string | null; sortOrder: number };

export const specializationService = {
  // §42.1/§42.3: cache-aside for the public catalog (10 min TTL), invalidated
  // on every mutation. cache helpers are fail-soft, so a Redis outage just
  // skips the cache (§42).
  async listPublic(): Promise<SpecListItem[]> {
    const cached = await cacheGet<SpecListItem[]>('specs:list');
    if (cached) return cached;
    const data = await prisma.specialization.findMany({
      where: { isActive: true, deletedAt: null },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: { id: true, name: true, slug: true, icon: true, sortOrder: true },
    });
    await cacheSet('specs:list', data, 600);
    return data;
  },

  // Public: a single active, non-deleted specialization.
  async getPublicById(id: string) {
    const row = await prisma.specialization.findFirst({
      where: { id, isActive: true, deletedAt: null },
      select: { id: true, name: true, slug: true, icon: true, sortOrder: true },
    });
    if (!row) throw Errors.notFound('Specialization');
    return row;
  },

  // Admin listing: includes inactive rows, excludes soft-deleted.
  listAdmin: () =>
    prisma.specialization.findMany({
      where: { deletedAt: null },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    }),

  async create(data: CreateInput) {
    const row = await prisma.specialization.create({
      data: {
        name: data.name,
        slug: slugify(data.name),
        icon: data.icon,
        sortOrder: data.sortOrder ?? 0,
      },
    });
    await cacheDel('specs:list');
    return row;
  },

  async update(id: string, data: UpdateInput) {
    const existing = await prisma.specialization.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw Errors.notFound('Specialization');

    const row = await prisma.specialization.update({
      where: { id },
      data: { ...data, ...(data.name ? { slug: slugify(data.name) } : {}) },
    });
    await cacheDel('specs:list');
    return row;
  },

  // Soft delete only — never hard-delete a specialization referenced by doctors.
  async softDelete(id: string) {
    const existing = await prisma.specialization.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw Errors.notFound('Specialization');
    await prisma.specialization.update({
      where: { id },
      data: { isActive: false, deletedAt: new Date() },
    });
    await cacheDel('specs:list');
  },
};
