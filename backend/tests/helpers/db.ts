import { prisma } from '../../src/config/prisma';
import argon2 from 'argon2';

// Wipe all tables between tests. The suite runs serially against the isolated
// doctor_appt_test DB (see globalSetup), so a full truncate is safe and fast.
export async function resetDb() {
  const tables = await prisma.$queryRaw<Array<{ tablename: string }>>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public'`;
  if (tables.length === 0) return;
  const list = tables.map((t) => `"${t.tablename}"`).join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
}

let seq = 0;
export const uniq = (prefix: string) => `${prefix}.${Date.now()}.${seq++}@test.dev`;

// ---------- Fixture factories ----------

export async function createPatient(overrides: { status?: 'ACTIVE' | 'SUSPENDED' } = {}) {
  const email = uniq('pt');
  const user = await prisma.user.create({
    data: {
      email,
      passwordHash: await argon2.hash('Password123!'),
      role: 'PATIENT',
      status: overrides.status ?? 'ACTIVE',
      emailVerified: true,
    },
  });
  const patient = await prisma.patient.create({
    data: { userId: user.id, fullName: 'Test Patient' },
  });
  return { user, patient };
}

export async function createVerifiedDoctor(dayOfWeek = 'MONDAY') {
  const email = uniq('dr');
  const user = await prisma.user.create({
    data: {
      email,
      passwordHash: await argon2.hash('Password123!'),
      role: 'DOCTOR',
      status: 'ACTIVE',
      emailVerified: true,
    },
  });
  const doctor = await prisma.doctor.create({
    data: {
      userId: user.id,
      fullName: 'Dr Test',
      registrationNumber: `REG-${Date.now()}-${seq++}`,
      qualification: 'MBBS',
      consultationFee: 50000,
      consultationTypes: ['IN_PERSON'],
      verificationStatus: 'VERIFIED',
      isActive: true,
    },
  });
  await prisma.doctorAvailability.create({
    data: { doctorId: doctor.id, dayOfWeek: dayOfWeek as never, startTime: '09:00', endTime: '12:00', slotDuration: 20 },
  });
  return { user, doctor };
}

export async function createAdmin(permissionCodes: string[] = []) {
  const email = uniq('ops');
  const role = await prisma.adminRole.create({
    data: { name: `OPS_${Date.now()}_${seq++}` },
  });
  for (const code of permissionCodes) {
    const permission = await prisma.adminPermission.upsert({
      where: { code },
      update: {},
      create: { code },
    });
    await prisma.rolePermission.create({ data: { roleId: role.id, permissionId: permission.id } });
  }
  const user = await prisma.user.create({
    data: {
      email,
      passwordHash: await argon2.hash('Password123!'),
      role: 'ADMIN',
      status: 'ACTIVE',
      emailVerified: true,
    },
  });
  await prisma.adminUser.create({
    data: { userId: user.id, fullName: 'Ops Admin', roleId: role.id },
  });
  return { user, role };
}

export async function createSuperAdmin() {
  const email = uniq('admin');
  const role = await prisma.adminRole.upsert({
    where: { name: 'SUPER_ADMIN' },
    update: {},
    create: { name: 'SUPER_ADMIN' },
  });
  const user = await prisma.user.create({
    data: {
      email,
      passwordHash: await argon2.hash('Password123!'),
      role: 'SUPER_ADMIN',
      status: 'ACTIVE',
      emailVerified: true,
    },
  });
  await prisma.adminUser.create({
    data: { userId: user.id, fullName: 'Super Admin', roleId: role.id },
  });
  return { user, role };
}

// ---------- Helpers ----------

// ISO date (YYYY-MM-DD) for the Nth upcoming given weekday.
export function nextWeekday(dayName: string, from = new Date()): string {
  const map: Record<string, number> = {
    SUNDAY: 0, MONDAY: 1, TUESDAY: 2, WEDNESDAY: 3, THURSDAY: 4, FRIDAY: 5, SATURDAY: 6,
  };
  const target = map[dayName];
  const d = new Date(from);
  d.setUTCDate(d.getUTCDate() + 2); // start 2 days out (past dates are rejected),
  // so the slot is always comfortably in the future — refund-tier (§22) and
  // cancellation-window assertions depend on a guaranteed >=24h lead.
  while (d.getUTCDay() !== target) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
