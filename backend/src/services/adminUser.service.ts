import argon2 from 'argon2';
import { prisma } from '../config/prisma';
import { Errors } from '../utils/errors';
import { audit } from '../utils/audit';

// Admin user management (guide §48 / doc §47): permission-gated in routes;
// suspension invalidates active sessions; every action writes an audit log.

const USER_ROLES = ['PATIENT', 'DOCTOR', 'ADMIN', 'SUPER_ADMIN'] as const;
const ACCOUNT_STATUSES = [
  'ACTIVE',
  'INACTIVE',
  'SUSPENDED',
  'PENDING_VERIFICATION',
  'DELETED',
] as const;

export const adminUserService = {
  async list(filter: { role?: string; status?: string; search?: string }, page: number, limit: number) {
    if (filter.role && !USER_ROLES.includes(filter.role as (typeof USER_ROLES)[number])) {
      throw Errors.validation([{ path: ['role'], message: 'Invalid role filter' }]);
    }
    if (
      filter.status &&
      !ACCOUNT_STATUSES.includes(filter.status as (typeof ACCOUNT_STATUSES)[number])
    ) {
      throw Errors.validation([{ path: ['status'], message: 'Invalid status filter' }]);
    }
    const where = {
      ...(filter.role ? { role: filter.role as never } : {}),
      ...(filter.status ? { status: filter.status as never } : {}),
      ...(filter.search
        ? {
            OR: [
              { email: { contains: filter.search, mode: 'insensitive' as const } },
              { phone: { contains: filter.search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };
    const [data, total] = await Promise.all([
      prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          email: true,
          phone: true,
          role: true,
          status: true,
          emailVerified: true,
          lastLoginAt: true,
          createdAt: true,
          patient: { select: { id: true, fullName: true } },
          doctor: { select: { id: true, fullName: true, verificationStatus: true } },
        },
      }),
      prisma.user.count({ where }),
    ]);
    return { data, total };
  },

  async get(id: string) {
    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        phone: true,
        role: true,
        status: true,
        emailVerified: true,
        lastLoginAt: true,
        createdAt: true,
        patient: { select: { id: true, fullName: true } },
        doctor: { select: { id: true, fullName: true, verificationStatus: true } },
        adminUser: { select: { id: true, isActive: true, role: { select: { name: true } } } },
      },
    });
    if (!user) throw Errors.notFound('User');
    return user;
  },

  async update(adminId: string, userId: string, data: { phone?: string; emailVerified?: boolean }) {
    const target = await this.get(userId);
    if (target.role === 'SUPER_ADMIN') throw Errors.forbidden();
    await prisma.user.update({ where: { id: userId }, data });
    await audit({
      actorId: adminId,
      action: 'USER_UPDATED',
      resource: `user_${userId}`,
      resourceId: userId,
      newValue: data,
    });
    return this.get(userId);
  },

  async setStatus(adminId: string, userId: string, status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED', reason?: string) {
    const user = await this.get(userId);
    if (user.role === 'SUPER_ADMIN') throw Errors.forbidden();

    return prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: userId }, data: { status } });
      // Suspension/deactivation invalidates all active sessions (§32.3).
      if (status !== 'ACTIVE') {
        await tx.refreshSession.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      await audit(
        {
          actorId: adminId,
          action: `USER_${status}`,
          resource: `user_${userId}`,
          resourceId: userId,
          newValue: { status, reason },
        },
        tx,
      );
      return { id: userId, status };
    });
  },

  // Restore a soft-deleted user (§44.3): clear deletedAt + status ACTIVE.
  async restore(adminId: string, userId: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw Errors.notFound('User');
    return prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { deletedAt: null, status: 'ACTIVE' },
      });
      await audit(
        {
          actorId: adminId,
          action: 'USER_RESTORED',
          resource: `user_${userId}`,
          resourceId: userId,
        },
        tx,
      );
      return { id: userId, status: 'ACTIVE' };
    });
  },

  // Soft delete (guide §44): cascades to profiles, revokes sessions.
  async softDelete(adminId: string, userId: string) {
    const user = await this.get(userId);
    if (user.role === 'SUPER_ADMIN') throw Errors.forbidden();
    return prisma.$transaction(async (tx) => {
      const now = new Date();
      await tx.user.update({ where: { id: userId }, data: { deletedAt: now, status: 'DELETED' } });
      await tx.patient.updateMany({ where: { userId }, data: { deletedAt: now } });
      await tx.doctor.updateMany({ where: { userId }, data: { deletedAt: now, isActive: false } });
      await tx.refreshSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now },
      });
      await audit(
        {
          actorId: adminId,
          action: 'USER_DELETED',
          resource: `user_${userId}`,
          resourceId: userId,
        },
        tx,
      );
      return { id: userId, status: 'DELETED' };
    });
  },

  // ---------- ADMIN STAFF (§49 /admin/admin-users; Appendix A: admins.*) ----------

  async listRoles() {
    const roles = await prisma.adminRole.findMany({
      orderBy: { name: 'asc' },
      include: {
        permissions: { include: { permission: { select: { code: true } } } },
        _count: { select: { admins: true } },
      },
    });
    return roles.map((role) => ({
      id: role.id,
      name: role.name,
      adminCount: role._count.admins,
      permissions: role.permissions
        .map((row) => row.permission.code)
        .sort((a, b) => a.localeCompare(b)),
    }));
  },

  async listAdmins(page: number, limit: number) {
    const [data, total] = await Promise.all([
      prisma.adminUser.findMany({
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          role: { select: { id: true, name: true } },
          user: { select: { id: true, email: true, status: true, role: true, lastLoginAt: true } },
        },
      }),
      prisma.adminUser.count(),
    ]);
    return { data, total };
  },

  async createAdmin(
    actor: { userId: string; role: string },
    input: { email: string; password: string; fullName: string; roleId: string },
  ) {
    // Appendix A: admin account management is SUPER_ADMIN-only.
    if (actor.role !== 'SUPER_ADMIN') throw Errors.forbidden();
    const role = await prisma.adminRole.findUnique({ where: { id: input.roleId } });
    if (!role) throw Errors.notFound('Admin role');

    const dup = await prisma.user.findUnique({ where: { email: input.email } });
    if (dup) throw Errors.validation([{ path: ['email'], message: 'Account already exists' }]);

    return prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: input.email,
          passwordHash: await argon2.hash(input.password),
          role: role.name === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : 'ADMIN',
          status: 'ACTIVE',
          emailVerified: true, // provisioned internally, no self-registration
        },
      });
      const admin = await tx.adminUser.create({
        data: { userId: user.id, fullName: input.fullName, roleId: role.id },
      });
      await audit(
        {
          actorId: actor.userId,
          action: 'ADMIN_CREATED',
          resource: `admin_${admin.id}`,
          resourceId: admin.id,
          newValue: { email: input.email, role: role.name },
        },
        tx,
      );
      return {
        id: admin.id,
        userId: user.id,
        email: user.email,
        fullName: admin.fullName,
        role: role.name,
      };
    });
  },

  async updateAdmin(
    actor: { userId: string; role: string },
    adminUserId: string,
    data: { fullName?: string; roleId?: string; isActive?: boolean },
  ) {
    // §2.4 / Appendix A: admin account management is SUPER_ADMIN-only.
    if (actor.role !== 'SUPER_ADMIN') throw Errors.forbidden();

    const existing = await prisma.adminUser.findUnique({
      where: { id: adminUserId },
      include: { role: { select: { name: true } } },
    });
    if (!existing) throw Errors.notFound('Admin user');

    let targetRoleName: string | undefined;
    if (data.roleId) {
      const role = await prisma.adminRole.findUnique({ where: { id: data.roleId } });
      if (!role) throw Errors.notFound('Admin role');
      targetRoleName = role.name;
    }

    return prisma.$transaction(async (tx) => {
      const updated = await tx.adminUser.update({
        where: { id: adminUserId },
        data: { fullName: data.fullName, roleId: data.roleId, isActive: data.isActive },
      });

      // users.role is the RBAC source of truth (§5.2) — keep it in sync.
      if (targetRoleName) {
        await tx.user.update({
          where: { id: existing.userId },
          data: { role: targetRoleName === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : 'ADMIN' },
        });
      }

      // Deactivating an admin invalidates its sessions (§32.3).
      if (data.isActive === false) {
        await tx.refreshSession.updateMany({
          where: { userId: existing.userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }

      await audit(
        { actorId: actor.userId, action: 'ADMIN_UPDATED', resource: `admin_${adminUserId}`, resourceId: adminUserId, newValue: data },
        tx,
      );
      return updated;
    });
  },
};
