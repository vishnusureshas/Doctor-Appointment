import { prisma } from '../config/prisma';
import { audit } from '../utils/audit';

// System settings service (guide §34.2). Needed as early as §18 (leave policy).

const cache = new Map<string, unknown>();

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  if (cache.has(key)) return cache.get(key) as T;
  const row = await prisma.systemSetting.findUnique({ where: { key } });
  const value = (row?.value as T) ?? fallback;
  cache.set(key, value);
  return value;
}

export async function setSetting(key: string, value: unknown, adminId: string) {
  const existing = await prisma.systemSetting.findUnique({ where: { key } });
  await prisma.$transaction(async (tx) => {
    await tx.systemSetting.upsert({
      where: { key },
      update: { value: value as never, updatedBy: adminId },
      create: { key, value: value as never, updatedBy: adminId },
    });
    await audit(
      {
        actorId: adminId,
        action: 'SETTING_UPDATED',
        resource: `setting_${key}`,
        resourceId: key,
        oldValue: existing?.value as object | undefined,
        newValue: value as object,
      },
      tx,
    );
  });
  cache.delete(key);
}

// Critical settings (guide §34.2) — validated before being written.
export const CRITICAL_SETTING_KEYS = [
  'platform_commission_pct',
  'refund_policy',
  'cancellation_window_hours',
  'leave_policy',
  'maintenance_mode',
] as const;
