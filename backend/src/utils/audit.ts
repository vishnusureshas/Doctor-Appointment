import { prisma } from '../config/prisma';
import type { Prisma } from '@prisma/client';
import type { UserRole } from '@prisma/client';

// Append-only audit helper (guide §33.2). Never update/delete audit rows.

export interface AuditInput {
  actorId: string | null;
  actorRole?: UserRole | null;
  action: string;
  resource: string;
  resourceId?: string | null;
  oldValue?: object;
  newValue?: object;
  ip?: string;
  userAgent?: string;
}

export async function audit(input: AuditInput, tx?: Prisma.TransactionClient) {
  const client = tx ?? prisma;
  await client.auditLog.create({
    data: {
      actorId: input.actorId,
      actorRole: (input.actorRole as UserRole | undefined) ?? null,
      action: input.action,
      resource: input.resource,
      resourceId: input.resourceId ?? null,
      oldValue: input.oldValue as never,
      newValue: input.newValue as never,
      ip: input.ip,
      userAgent: input.userAgent,
    },
  });
}
