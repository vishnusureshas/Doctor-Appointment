import { prisma } from '../config/prisma';
import { Errors } from '../utils/errors';
import { cacheDel } from '../utils/cache';
import type { z } from 'zod';
import type { couponSchemas } from '../validators/coupon.schema';

type CreateInput = z.infer<typeof couponSchemas.create>;
type UpdateInput = z.infer<typeof couponSchemas.update>;

export const couponAdminService = {
  async list(page: number, limit: number) {
    const where = { deletedAt: null };
    const [data, total] = await Promise.all([
      prisma.coupon.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.coupon.count({ where }),
    ]);
    return { data, total };
  },

  async create(data: CreateInput) {
    const coupon = await prisma.coupon.create({
      data: {
        code: data.code.toUpperCase(),
        discountType: data.discountType,
        discountValue: data.discountValue,
        minimumOrder: data.minimumOrder ?? 0,
        maximumDiscount: data.maximumDiscount,
        usageLimit: data.usageLimit,
        perUserLimit: data.perUserLimit ?? 1,
        startAt: new Date(data.startAt),
        expiresAt: new Date(data.expiresAt),
        specializationId: data.specializationId,
      },
    });
    await cacheDel('specs:list'); // keep catalog cache fresh (§42.3)
    return coupon;
  },

  async update(id: string, data: UpdateInput) {
    const existing = await prisma.coupon.findUnique({ where: { id } });
    if (!existing || existing.deletedAt) throw Errors.notFound('Coupon');
    return prisma.coupon.update({
      where: { id },
      data: {
        ...data,
        code: data.code ? data.code.toUpperCase() : undefined,
        startAt: data.startAt ? new Date(data.startAt) : undefined,
        expiresAt: data.expiresAt ? new Date(data.expiresAt) : undefined,
      },
    });
  },

  async softDelete(id: string) {
    const existing = await prisma.coupon.findUnique({ where: { id } });
    if (!existing || existing.deletedAt) throw Errors.notFound('Coupon');
    await prisma.coupon.update({ where: { id }, data: { deletedAt: new Date(), isActive: false } });
  },
};
