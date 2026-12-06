import { prisma } from '../config/prisma';
import type { UserRole } from '@prisma/client';

// Admin capability codes granted by the RBAC role. Returned with the auth user
// so the SPA can hide actions it knows the API will reject.
export async function getPermissionsForUser(
  userId: string,
  role: UserRole | string,
): Promise<string[]> {
  if (role === 'SUPER_ADMIN') {
    const rows = await prisma.adminPermission.findMany({
      select: { code: true },
      orderBy: { code: 'asc' },
    });
    return rows.map((row) => row.code);
  }
  if (role !== 'ADMIN') return [];

  const admin = await prisma.adminUser.findUnique({
    where: { userId },
    select: {
      isActive: true,
      role: { select: { permissions: { select: { permission: { select: { code: true } } } } } },
    },
  });
  if (!admin?.isActive) return [];
  return admin.role.permissions
    .map((row) => row.permission.code)
    .sort((a, b) => a.localeCompare(b));
}
