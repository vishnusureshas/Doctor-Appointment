import argon2 from 'argon2';
import { prisma } from '../config/prisma';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { Errors } from '../utils/errors';
import { signAccess, generateRefreshToken, hashToken } from '../utils/tokens';
import { parseDurationMs } from '../utils/duration';
import { notify, defaultChannels } from './notification.service';
import { getPermissionsForUser } from './permission.service';
import type { UserRole } from '@prisma/client';

const REFRESH_TTL_MS = parseDurationMs(env.JWT_REFRESH_TTL);
const RESET_TTL_MS = 30 * 60 * 1000; // 30 minutes
const VERIFY_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

async function resolveProfileId(userId: string, role: UserRole): Promise<string | undefined> {
  if (role === 'PATIENT') return (await prisma.patient.findUnique({ where: { userId } }))?.id;
  if (role === 'DOCTOR') return (await prisma.doctor.findUnique({ where: { userId } }))?.id;
  return undefined;
}

// §31.6: alert every active admin account that a doctor awaits verification.
async function notifyAdminsOfNewDoctor(doctorId: string) {
  const admins = await prisma.adminUser.findMany({
    where: { isActive: true },
    select: { userId: true },
  });
  await Promise.all(
    admins.map((a) =>
      notify(
        a.userId,
        'DOCTOR_REGISTERED',
        'New doctor registration',
        'A new doctor has registered and is awaiting verification.',
        { doctorId },
        defaultChannels(),
      ),
    ),
  );
}

export const authService = {
  // ---------- PATIENT REGISTRATION ----------
  async registerPatient(input: { fullName: string; email: string; password: string; phone?: string }) {
    const email = input.email.trim().toLowerCase();
    const phone = input.phone?.trim() || undefined;
    const dup = await prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
    });
    if (dup) throw Errors.accountExists();

    const verifyToken = generateRefreshToken();
    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email,
          phone,
          passwordHash: await argon2.hash(input.password),
          role: 'PATIENT',
          status: 'PENDING_VERIFICATION',
        },
      });
      await tx.patient.create({ data: { userId: created.id, fullName: input.fullName } });

      await tx.emailVerificationToken.create({
        data: {
          userId: created.id,
          tokenHash: hashToken(verifyToken),
          expiresAt: new Date(Date.now() + VERIFY_TTL_MS),
        },
      });
      return created;
    });

    // §31.1: welcome notification for the new account.
    await Promise.all([
      notify(
        user.id,
        'ACCOUNT_CREATED',
        'Welcome to Doctor Appointments',
        'Your patient account has been created. Verify your email to get started.',
        {},
        defaultChannels(),
      ).catch((e: unknown) => logger.warn(`ACCOUNT_CREATED notify failed: ${(e as Error).message}`)),
      // §31.5: verification email carries the raw token in the EMAIL job
      // payload only (EMAIL channel activates only when SMTP_URL is configured;
      // the IN_APP row is always created and never stores the token).
      notify(
        user.id,
        'EMAIL_VERIFICATION',
        'Verify your email address',
        'Use the link in this email to verify your account.',
        {},
        defaultChannels(),
        { emailData: { token: verifyToken } },
      ).catch((e: unknown) => logger.warn(`verification notify failed: ${(e as Error).message}`)),
    ]);
    // Dev fallback while no SMTP provider is configured.
    if (env.NODE_ENV !== 'production') {
      logger.warn(`[dev] email verification token for ${input.email}: ${verifyToken}`);
    }
    return user;
  },

  // ---------- DOCTOR REGISTRATION ----------
  async registerDoctor(input: { fullName: string; email: string; password: string; phone?: string }) {
    const email = input.email.trim().toLowerCase();
    const phone = input.phone?.trim() || undefined;
    const dup = await prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
    });
    if (dup) throw Errors.accountExists();

    const verifyToken = generateRefreshToken();
    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          phone,
          passwordHash: await argon2.hash(input.password),
          role: 'DOCTOR',
          status: 'PENDING_VERIFICATION',
        },
      });
      const doctor = await tx.doctor.create({
        data: {
          userId: user.id,
          fullName: input.fullName,
          registrationNumber: `PENDING-${user.id}`, // unique placeholder, replaced before verification submit
          qualification: '',
          consultationFee: 0, // set before verification submit
          verificationStatus: 'PENDING',
        },
      });
      await tx.emailVerificationToken.create({
        data: {
          userId: user.id,
          tokenHash: hashToken(verifyToken),
          expiresAt: new Date(Date.now() + VERIFY_TTL_MS),
        },
      });
      return { user, doctor };
    });

    // §31.1/§31.6: welcome notification for the doctor account, then alert
    // every active admin that a registration awaits verification.
    await Promise.all([
      notify(
        result.user.id,
        'ACCOUNT_CREATED',
        'Welcome to Doctor Appointments',
        'Your doctor account has been created. Verify your email, complete your profile and submit it for verification.',
        {},
        defaultChannels(),
      ).catch((e: unknown) => logger.warn(`ACCOUNT_CREATED notify failed: ${(e as Error).message}`)),
      notify(
        result.user.id,
        'EMAIL_VERIFICATION',
        'Verify your email address',
        'Use the link in this email to verify your account.',
        {},
        defaultChannels(),
        { emailData: { token: verifyToken } },
      ).catch((e: unknown) => logger.warn(`verification notify failed: ${(e as Error).message}`)),
    ]);
    if (env.NODE_ENV !== 'production') {
      logger.warn(`[dev] email verification token for ${input.email}: ${verifyToken}`);
    }
    void notifyAdminsOfNewDoctor(result.doctor.id).catch((e: unknown) =>
      logger.warn(`doctor-registration admin alert failed: ${(e as Error).message}`),
    );
    return result;
  },

  // ---------- LOGIN (all roles) ----------
  async login(email: string, password: string, meta: { ip?: string; userAgent?: string }) {
    const user = await prisma.user.findFirst({
      where: { email: { equals: email.trim().toLowerCase(), mode: 'insensitive' } },
    });
    if (!user) throw Errors.invalidCredentials();

    if (user.status === 'SUSPENDED') throw Errors.accountSuspended();
    if (user.status === 'PENDING_VERIFICATION') throw Errors.accountNotVerified();
    if (user.status === 'INACTIVE') throw Errors.accountInactive();
    if (user.status === 'DELETED') throw Errors.invalidCredentials();

    const valid = await argon2.verify(user.passwordHash, password);
    if (!valid) throw Errors.invalidCredentials();

    const profileId = await resolveProfileId(user.id, user.role);

    const accessToken = signAccess({ sub: user.id, role: user.role, profileId });
    const refreshToken = generateRefreshToken();

    await prisma.refreshSession.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(refreshToken),
        ip: meta.ip,
        userAgent: meta.userAgent,
        expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
      },
    });
      await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });

      const permissions = await getPermissionsForUser(user.id, user.role);

      return {
        accessToken,
        refreshToken,
        user: { id: user.id, email: user.email, role: user.role, status: user.status, permissions },
      };
  },

  // ---------- REFRESH (rotate) ----------
  async refresh(rawToken: string) {
    if (!rawToken) throw Errors.invalidCredentials();
    const row = await prisma.refreshSession.findUnique({ where: { tokenHash: hashToken(rawToken) } });
    if (!row || row.revokedAt || row.expiresAt < new Date()) throw Errors.invalidCredentials();

    const user = await prisma.user.findUnique({ where: { id: row.userId } });
    if (!user || user.status === 'INACTIVE') throw Errors.accountInactive();
    if (user.status === 'PENDING_VERIFICATION') throw Errors.accountNotVerified();
    if (user.status === 'SUSPENDED' || user.status === 'DELETED') {
      throw Errors.invalidCredentials();
    }

    const profileId = await resolveProfileId(user.id, user.role);
    const newRefresh = generateRefreshToken();

    await prisma.$transaction([
      prisma.refreshSession.update({ where: { id: row.id }, data: { revokedAt: new Date() } }),
      prisma.refreshSession.create({
        data: {
          userId: user.id,
          tokenHash: hashToken(newRefresh),
          expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
        },
      }),
    ]);

    return {
      accessToken: signAccess({ sub: user.id, role: user.role, profileId }),
      refreshToken: newRefresh,
    };
  },

  // ---------- LOGOUT ----------
  async logout(rawToken: string) {
    await prisma.refreshSession.updateMany({
      where: { tokenHash: hashToken(rawToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  },

  // ---------- EMAIL VERIFICATION ----------
  async verifyEmail(rawToken: string) {
    const row = await prisma.emailVerificationToken.findUnique({
      where: { tokenHash: hashToken(rawToken) },
    });
    if (!row || row.usedAt || row.expiresAt < new Date()) throw Errors.invalidCredentials();

    await prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({ where: { id: row.userId } });
      if (!user) throw Errors.invalidCredentials();
      if (user.status === 'SUSPENDED') throw Errors.accountSuspended();
      if (user.status === 'DELETED' || user.status === 'INACTIVE') throw Errors.invalidCredentials();

      const now = new Date();
      const claimed = await tx.emailVerificationToken.updateMany({
        where: { id: row.id, usedAt: null },
        data: { usedAt: now },
      });
      if (claimed.count !== 1) throw Errors.invalidCredentials();
      // Only one verification link stays valid at a time.
      await tx.emailVerificationToken.updateMany({
        where: { userId: row.userId, usedAt: null },
        data: { usedAt: now },
      });
      await tx.user.update({
        where: { id: user.id },
        data: {
          emailVerified: true,
          ...(user.status === 'PENDING_VERIFICATION' ? { status: 'ACTIVE' } : {}),
        },
      });
    });
  },

  // ---------- PASSWORD RESET (request) ----------
  async requestPasswordReset(email: string) {
    const user = await prisma.user.findFirst({
      where: { email: { equals: email.trim().toLowerCase(), mode: 'insensitive' } },
    });
    // Do NOT reveal whether the email exists (doc §6.5)
    if (!user) return;
    const token = generateRefreshToken();
    await prisma.$transaction([
      // Invalidate earlier unused reset links whenever a new one is issued.
      prisma.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: new Date() },
      }),
      prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: hashToken(token),
          expiresAt: new Date(Date.now() + RESET_TTL_MS),
        },
      }),
    ]);
    // §31.5: reset email carries the raw `token` in the EMAIL job payload only.
    void notify(
      user.id,
      'PASSWORD_RESET',
      'Reset your password',
      'A password reset was requested for your account.',
      {},
      defaultChannels(),
      { emailData: { token } },
    ).catch((e: unknown) => logger.warn(`password-reset notify failed: ${(e as Error).message}`));
    // Dev fallback while no SMTP provider is configured.
    if (env.NODE_ENV !== 'production') {
      logger.warn(`[dev] password reset token for ${email}: ${token}`);
    }
  },

  // ---------- PASSWORD RESET (confirm) ----------
  async resetPassword(rawToken: string, newPassword: string) {
    const row = await prisma.passwordResetToken.findUnique({
      where: { tokenHash: hashToken(rawToken) },
    });
    if (!row || row.usedAt || row.expiresAt < new Date()) throw Errors.invalidCredentials();
    const passwordHash = await argon2.hash(newPassword);

    await prisma.$transaction(async (tx) => {
      const now = new Date();
      const claimed = await tx.passwordResetToken.updateMany({
        where: { id: row.id, usedAt: null },
        data: { usedAt: now },
      });
      if (claimed.count !== 1) throw Errors.invalidCredentials();
      await tx.passwordResetToken.updateMany({
        where: { userId: row.userId, usedAt: null },
        data: { usedAt: now },
      });
      await tx.user.update({ where: { id: row.userId }, data: { passwordHash } });
      // invalidate all sessions after reset
      await tx.refreshSession.updateMany({
        where: { userId: row.userId, revokedAt: null },
        data: { revokedAt: now },
      });
    });
  },
};
