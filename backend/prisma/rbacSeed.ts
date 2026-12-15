import type { PrismaClient } from '@prisma/client';
import argon2 from 'argon2';

export const ADMIN_PERMISSIONS = [
  'dashboard.read',
  'users.read', 'users.write', 'users.suspend',
  'doctors.read', 'doctors.verify', 'doctors.reject', 'doctors.suspend',
  'specializations.read', 'specializations.write',
  'clinics.read', 'clinics.write',
  'appointments.read', 'appointments.manage', 'appointments.cancel', 'appointments.reschedule',
  'payments.read', 'payments.refund',
  'payouts.read', 'payouts.write',
  'medical_records.read',
  'reviews.read', 'reviews.moderate',
  'complaints.read', 'complaints.manage',
  'coupons.read', 'coupons.write',
  'reports.read', 'reports.export',
  'cms.read', 'cms.write',
  'settings.read', 'settings.write',
  'admins.read', 'admins.write',
  'audit_logs.read',
] as const;

export const OPERATIONS_PERMISSIONS = [
  'dashboard.read', 'users.read', 'doctors.read', 'doctors.verify', 'doctors.reject',
  'clinics.read',
  'appointments.read', 'appointments.manage', 'reviews.read', 'reviews.moderate',
  'complaints.read', 'complaints.manage', 'reports.read',
] as const;

export const FINANCE_PERMISSIONS = [
  'dashboard.read', 'payments.read', 'payments.refund', 'payouts.read', 'payouts.write',
  'reports.read', 'reports.export',
] as const;

const DEMO_SUPER_ADMIN_PASSWORD = 'ChangeMe123!';

async function ensureRole(prisma: PrismaClient, name: string, permissionCodes: readonly string[]) {
  const role = await prisma.adminRole.upsert({
    where: { name },
    update: {},
    create: { name },
  });

  for (const code of permissionCodes) {
    const permission = await prisma.adminPermission.upsert({
      where: { code },
      update: {},
      create: { code },
    });
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: role.id, permissionId: permission.id } },
      update: {},
      create: { roleId: role.id, permissionId: permission.id },
    });
  }
  return role;
}

export async function ensureAdminRbac(prisma: PrismaClient) {
  const superAdminRole = await ensureRole(prisma, 'SUPER_ADMIN', ADMIN_PERMISSIONS);
  await ensureRole(prisma, 'OPERATIONS', OPERATIONS_PERMISSIONS);
  await ensureRole(prisma, 'FINANCE', FINANCE_PERMISSIONS);
  return superAdminRole;
}

export type BootstrapSuperAdminInput = {
  email: string;
  password: string;
  fullName?: string;
};

export async function bootstrapSuperAdmin(
  prisma: PrismaClient,
  input: BootstrapSuperAdminInput,
) {
  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('SUPER_ADMIN_EMAIL must be a valid email address');
  }
  if (input.password.length < 12) {
    throw new Error('SUPER_ADMIN_PASSWORD must be at least 12 characters');
  }
  if (input.password === DEMO_SUPER_ADMIN_PASSWORD) {
    throw new Error('SUPER_ADMIN_PASSWORD must not be the demo password');
  }

  const role = await prisma.adminRole.findUnique({ where: { name: 'SUPER_ADMIN' } });
  if (!role) {
    throw new Error('SUPER_ADMIN role is missing; run ensureAdminRbac first');
  }

  const fullName = input.fullName?.trim() || 'Super Admin';
  const existing = await prisma.user.findUnique({ where: { email } });

  if (existing) {
    if (existing.role !== 'SUPER_ADMIN') {
      throw new Error(`User ${email} already exists with role ${existing.role}`);
    }
    const admin = await prisma.adminUser.upsert({
      where: { userId: existing.id },
      update: { roleId: role.id, fullName },
      create: { userId: existing.id, fullName, roleId: role.id },
    });
    console.log(`Super admin already exists: ${email} (password unchanged)`);
    return { created: false, userId: existing.id, adminUserId: admin.id };
  }

  const user = await prisma.user.create({
    data: {
      email,
      passwordHash: await argon2.hash(input.password),
      role: 'SUPER_ADMIN',
      status: 'ACTIVE',
      emailVerified: true,
    },
  });
  const admin = await prisma.adminUser.create({
    data: { userId: user.id, fullName, roleId: role.id },
  });

  console.log(`Super admin created: ${email}`);
  return { created: true, userId: user.id, adminUserId: admin.id };
}

export async function bootstrapSuperAdminFromEnv(
  prisma: PrismaClient,
  values: NodeJS.ProcessEnv = process.env,
) {
  const email = values.SUPER_ADMIN_EMAIL?.trim();
  const password = values.SUPER_ADMIN_PASSWORD;
  if (!email && !password) {
    console.log('Super admin bootstrap skipped: SUPER_ADMIN_EMAIL/PASSWORD not set.');
    return null;
  }
  if (!email || !password) {
    throw new Error('Set both SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD, or leave both unset');
  }
  return bootstrapSuperAdmin(prisma, {
    email,
    password,
    fullName: values.SUPER_ADMIN_FULL_NAME,
  });
}
