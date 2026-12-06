import { prisma } from '../config/prisma';
import { AppError } from '../utils/errors';
import type { Prisma } from '@prisma/client';

// Coupon evaluation (guide §29.1) — atomic rules from doc §54.

export const couponService = {
  async evaluate(code: string, userId: string, doctorId: string, orderAmount: number) {
    const coupon = await prisma.coupon.findUnique({ where: { code } });
    if (!coupon || !coupon.isActive || coupon.deletedAt) {
      throw new AppError(400, 'COUPON_INVALID', 'Invalid coupon');
    }

    const now = new Date();
    if (now < coupon.startAt || now >= coupon.expiresAt) {
      throw new AppError(400, 'COUPON_EXPIRED', 'Coupon expired');
    }
    if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) {
      throw new AppError(400, 'COUPON_EXHAUSTED', 'Coupon usage limit reached');
    }
    if (orderAmount < coupon.minimumOrder) {
      throw new AppError(400, 'COUPON_MIN_ORDER', 'Order below minimum');
    }

    const userUses = await prisma.couponRedemption.count({
      where: { couponId: coupon.id, userId },
    });
    if (userUses >= coupon.perUserLimit) {
      throw new AppError(400, 'COUPON_USER_LIMIT', 'Per-user limit reached');
    }

    if (coupon.specializationId) {
      const matches = await prisma.doctorSpecialization.count({
        where: { doctorId, specializationId: coupon.specializationId },
      });
      if (!matches) {
        throw new AppError(400, 'COUPON_NOT_APPLICABLE', 'Coupon not applicable to this doctor');
      }
    }

    let discount =
      coupon.discountType === 'FLAT'
        ? coupon.discountValue
        : Math.round((orderAmount * coupon.discountValue) / 100);
    if (coupon.maximumDiscount) discount = Math.min(discount, coupon.maximumDiscount);
    discount = Math.min(discount, orderAmount);

    return { couponId: coupon.id, discount };
  },

  // Redeem atomically at confirmation (§29.2): conditional increment +
  // redemption row (unique on couponId+appointmentId) prevents double use.
  async redeem(
    tx: Prisma.TransactionClient,
    couponId: string,
    userId: string,
    appointmentId: string,
    amount: number,
  ) {
    const updated = await tx.coupon.updateMany({
      where: { id: couponId, isActive: true, deletedAt: null },
      data: { usedCount: { increment: 1 } },
    });
    if (updated.count === 0) {
      throw new AppError(400, 'COUPON_INVALID', 'Invalid coupon');
    }
    await tx.couponRedemption.create({
      data: { couponId, userId, appointmentId, amount },
    });
  },
};
