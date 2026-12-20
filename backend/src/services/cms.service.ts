import { prisma } from '../config/prisma';
import { Errors } from '../utils/errors';
import { cacheGet, cacheSet, cacheDel } from '../utils/cache';

// CMS (guide §34.1): DRAFT -> PUBLISHED -> ARCHIVED. Public reads are cached.

const ALLOWED_TRANSITIONS: Record<string, readonly string[]> = {
  DRAFT: ['PUBLISHED'],
  PUBLISHED: ['ARCHIVED'],
  ARCHIVED: [],
};

export const cmsService = {
  async getPublished(slug: string) {
    const cached = await cacheGet(`cms:${slug}`);
    if (cached) return cached;
    const row = await prisma.cmsContent.findUnique({ where: { slug } });
    if (!row || row.status !== 'PUBLISHED') return null;
    const data = { slug: row.slug, title: row.title, body: row.body };
    await cacheSet(`cms:${slug}`, data, 600);
    return data;
  },

  list() {
    return prisma.cmsContent.findMany({ orderBy: { updatedAt: 'desc' } });
  },

  async create(data: { slug: string; title: string; body: string }) {
    const row = await prisma.cmsContent.create({ data });
    return row;
  },

  async update(id: string, data: { title?: string; body?: string; status?: string }) {
    const existing = await prisma.cmsContent.findUnique({ where: { id } });
    if (!existing) throw Errors.notFound('CMS content');
    if (
      data.status &&
      data.status !== existing.status &&
      !(ALLOWED_TRANSITIONS[existing.status] ?? []).includes(data.status)
    ) {
      throw Errors.invalidTransition();
    }
    const row = await prisma.cmsContent.update({
      where: { id },
      data: { ...data, status: data.status as never },
    });
    await cacheDel(`cms:${existing.slug}`);
    return row;
  },

  async publish(id: string, updatedBy: string) {
    const existing = await prisma.cmsContent.findUnique({ where: { id } });
    if (!existing) throw Errors.notFound('CMS content');
    if (existing.status === 'ARCHIVED') throw Errors.invalidTransition();
    const row = await prisma.cmsContent.update({
      where: { id },
      data: { status: 'PUBLISHED', updatedBy },
    });
    await cacheDel(`cms:${existing.slug}`);
    return row;
  },
};
