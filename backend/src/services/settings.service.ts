import { prisma } from '../config/prisma';
import { audit } from '../utils/audit';
import { Errors } from '../utils/errors';

// System settings service (guide §34.2). Needed as early as §18 (leave policy).

const cache = new Map<string, unknown>();

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  if (cache.has(key)) return cache.get(key) as T;
  const row = await prisma.systemSetting.findUnique({ where: { key } });
  const value = (row?.value as T) ?? fallback;
  cache.set(key, value);
  return value;
}

const invalid = (path: string, message: string) =>
  Errors.validation([{ path: [path], message }]);

// Critical settings (guide §34.2) — validated before being written.
export function validateSettingValue(key: string, value: unknown) {
  switch (key) {
    case 'platform_commission_pct':
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100) {
        throw invalid('value', 'platform_commission_pct must be a number between 0 and 100');
      }
      break;
    case 'refund_policy': {
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        throw invalid('value', 'refund_policy must be an object with hours24 and hours12');
      }
      const policy = value as Record<string, unknown>;
      for (const field of ['hours24', 'hours12'] as const) {
        const pct = policy[field];
        if (typeof pct !== 'number' || !Number.isFinite(pct) || pct < 0 || pct > 100) {
          throw invalid('value', `refund_policy.${field} must be a number between 0 and 100`);
        }
      }
      if ((policy.hours12 as number) > (policy.hours24 as number)) {
        throw invalid('value', 'refund_policy.hours12 cannot exceed hours24');
      }
      break;
    }
    case 'cancellation_window_hours':
      if (
        typeof value !== 'number' ||
        !Number.isInteger(value) ||
        value < 0 ||
        value > 720
      ) {
        throw invalid('value', 'cancellation_window_hours must be an integer between 0 and 720');
      }
      break;
    case 'leave_policy':
      if (value !== 'PREVENT' && value !== 'AUTO_FLAG') {
        throw invalid('value', 'leave_policy must be PREVENT or AUTO_FLAG');
      }
      break;
    case 'maintenance_mode':
      if (typeof value !== 'boolean') {
        throw invalid('value', 'maintenance_mode must be a boolean');
      }
      break;
    case 'default_slot_duration':
      if (
        typeof value !== 'number' ||
        !Number.isInteger(value) ||
        value < 5 ||
        value > 240
      ) {
        throw invalid('value', 'default_slot_duration must be an integer between 5 and 240');
      }
      break;
    case 'auto_create_medical_record':
      if (typeof value !== 'boolean') {
        throw invalid('value', 'auto_create_medical_record must be a boolean');
      }
      break;
    case 'timezone':
      if (typeof value !== 'string' || value.length < 1 || value.length > 64) {
        throw invalid('value', 'timezone must be a non-empty string up to 64 characters');
      }
      break;
    case 'currency':
      if (typeof value !== 'string' || !/^[A-Z]{3}$/.test(value)) {
        throw invalid('value', 'currency must be a 3-letter uppercase code');
      }
      break;
    default:
      break;
  }
}

export async function setSetting(key: string, value: unknown, adminId: string) {
  validateSettingValue(key, value);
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

// Critical settings (guide §34.2) that must be validated before being written.
export const CRITICAL_SETTING_KEYS = [
  'platform_commission_pct',
  'refund_policy',
  'cancellation_window_hours',
  'leave_policy',
  'maintenance_mode',
] as const;
