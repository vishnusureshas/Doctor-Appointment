import { PrismaClient } from '@prisma/client';
import argon2 from 'argon2';

const prisma = new PrismaClient();

// Admin permission catalog (guide §2.3 / Appendix A)
const ADMIN_PERMISSIONS = [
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
];

const SPECIALIZATIONS = [
  'Cardiology', 'Dermatology', 'Neurology', 'Pediatrics', 'Orthopedics',
  'Gynecology', 'ENT', 'Dentistry', 'General Medicine', 'Psychiatry',
  'Ophthalmology', 'Urology',
];

// Demo clinics (§53). Idempotent: matched by name on each seed run.
const CLINICS = [
  {
    name: 'City Health Clinic',
    address: '12 MG Road',
    city: 'Bengaluru',
    timezone: 'Asia/Kolkata',
  },
  {
    name: 'Lakeside Medical Centre',
    address: '45 Lake View Road',
    city: 'Bengaluru',
    timezone: 'Asia/Kolkata',
  },
  {
    name: 'Northside Family Clinic',
    address: '8 Park Street',
    city: 'Mumbai',
    timezone: 'Asia/Kolkata',
  },
];

const CLINIC_DAYS = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
] as const;

// Demo logins for manual/UI testing (created idempotently).
const DEMO_PATIENT = {
  email: 'patient@example.com',
  password: 'Patient123!',
  fullName: 'Demo Patient',
};
const DEMO_DOCTOR = {
  email: 'doctor@example.com',
  password: 'Doctor123!',
  fullName: 'Dr Demo',
  registrationNumber: 'DEMO-REG-001',
};

// Non-super roles get a subset by default; super admin gets everything.
const OPERATIONS_PERMISSIONS = [
  'dashboard.read', 'users.read', 'doctors.read', 'doctors.verify', 'doctors.reject',
  'clinics.read',
  'appointments.read', 'appointments.manage', 'reviews.read', 'reviews.moderate',
  'complaints.read', 'complaints.manage', 'reports.read',
];
const FINANCE_PERMISSIONS = [
  'dashboard.read', 'payments.read', 'payments.refund', 'payouts.read', 'payouts.write',
  'reports.read', 'reports.export',
];

async function ensureRole(name: string, permissionCodes: string[]) {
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

async function main() {
  console.log('Seeding admin roles, permissions, specializations and super admin...');

  const superAdminRole = await ensureRole('SUPER_ADMIN', ADMIN_PERMISSIONS);
  await ensureRole('OPERATIONS', OPERATIONS_PERMISSIONS);
  await ensureRole('FINANCE', FINANCE_PERMISSIONS);

  for (const name of SPECIALIZATIONS) {
    const slug = name.toLowerCase().replace(/\s+/g, '-');
    await prisma.specialization.upsert({
      where: { name },
      update: { slug },
      create: { name, slug },
    });
  }

  // Demo patient + verified doctor so every role can be exercised end-to-end.
  const demoPatientUser = await prisma.user.upsert({
    where: { email: DEMO_PATIENT.email },
    update: { status: 'ACTIVE', emailVerified: true },
    create: {
      email: DEMO_PATIENT.email,
      passwordHash: await argon2.hash(DEMO_PATIENT.password),
      role: 'PATIENT',
      status: 'ACTIVE',
      emailVerified: true,
    },
  });
  await prisma.patient.upsert({
    where: { userId: demoPatientUser.id },
    update: { fullName: DEMO_PATIENT.fullName },
    create: {
      userId: demoPatientUser.id,
      fullName: DEMO_PATIENT.fullName,
      gender: 'UNDISCLOSED',
      city: 'Bengaluru',
      country: 'India',
      preferredLanguage: 'English',
    },
  });

  const demoDoctorUser = await prisma.user.upsert({
    where: { email: DEMO_DOCTOR.email },
    update: { status: 'ACTIVE', emailVerified: true },
    create: {
      email: DEMO_DOCTOR.email,
      passwordHash: await argon2.hash(DEMO_DOCTOR.password),
      role: 'DOCTOR',
      status: 'ACTIVE',
      emailVerified: true,
    },
  });
  const demoDoctor = await prisma.doctor.upsert({
    where: { userId: demoDoctorUser.id },
    update: {
      fullName: DEMO_DOCTOR.fullName,
      verificationStatus: 'VERIFIED',
      isActive: true,
    },
    create: {
      userId: demoDoctorUser.id,
      fullName: DEMO_DOCTOR.fullName,
      registrationNumber: DEMO_DOCTOR.registrationNumber,
      qualification: 'MBBS, MD (General Medicine)',
      experienceYears: 8,
      bio: 'Demo doctor profile for testing clinic-based booking.',
      languages: ['English', 'Hindi'],
      consultationFee: 80000,
      currency: 'INR',
      consultationTypes: ['IN_PERSON', 'VIDEO'],
      verificationStatus: 'VERIFIED',
      isActive: true,
    },
  });
  const generalMedicine = await prisma.specialization.findUnique({
    where: { name: 'General Medicine' },
  });
  if (generalMedicine) {
    await prisma.doctorSpecialization.upsert({
      where: {
        doctorId_specializationId: {
          doctorId: demoDoctor.id,
          specializationId: generalMedicine.id,
        },
      },
      update: { isPrimary: true },
      create: {
        doctorId: demoDoctor.id,
        specializationId: generalMedicine.id,
        isPrimary: true,
      },
    });
  }

  // Demo clinics + attach existing doctors so the locations flow is testable.
  const clinicRows = [];
  for (const clinicData of CLINICS) {
    const existingClinic = await prisma.clinic.findFirst({ where: { name: clinicData.name } });
    const clinic = existingClinic
      ? await prisma.clinic.update({
          where: { id: existingClinic.id },
          data: { ...clinicData, isActive: true },
        })
      : await prisma.clinic.create({ data: { ...clinicData, isActive: true } });
    clinicRows.push(clinic);
  }

  const doctors = await prisma.doctor.findMany({
    where: { deletedAt: null, verificationStatus: 'VERIFIED', isActive: true },
    select: { id: true },
  });
  for (let i = 0; i < doctors.length; i += 1) {
    const doctor = doctors[i];
    const assignedClinics =
      clinicRows.length > 1
        ? [clinicRows[i % clinicRows.length], clinicRows[(i + 1) % clinicRows.length]]
        : clinicRows;
    for (const clinic of assignedClinics) {
      await prisma.doctorClinic.upsert({
        where: { doctorId_clinicId: { doctorId: doctor.id, clinicId: clinic.id } },
        update: {},
        create: { doctorId: doctor.id, clinicId: clinic.id },
      });
      for (const dayOfWeek of CLINIC_DAYS) {
        const existingSchedule = await prisma.clinicSchedule.findFirst({
          where: {
            doctorId: doctor.id,
            clinicId: clinic.id,
            dayOfWeek,
            startTime: '09:00',
          },
        });
        if (!existingSchedule) {
          await prisma.clinicSchedule.create({
            data: {
              doctorId: doctor.id,
              clinicId: clinic.id,
              dayOfWeek,
              startTime: '09:00',
              endTime: '17:00',
              slotDuration: 20,
            },
          });
        }
      }
    }
  }

  // Default platform settings
  const defaults: Array<{ key: string; value: unknown }> = [
    { key: 'platform_commission_pct', value: 10 },
    { key: 'cancellation_window_hours', value: 12 },
    { key: 'refund_policy', value: { hours24: 100, hours12: 50 } },
    { key: 'leave_policy', value: 'PREVENT' },
    { key: 'default_slot_duration', value: 20 },
    { key: 'timezone', value: 'Asia/Kolkata' },
    { key: 'currency', value: 'INR' },
    { key: 'maintenance_mode', value: false },
  ];
  for (const s of defaults) {
    await prisma.systemSetting.upsert({
      where: { key: s.key },
      update: {},
      create: { key: s.key, value: s.value as never },
    });
  }

  // Super admin user
  const email = 'superadmin@example.com';
  const password = 'ChangeMe123!';
  const existing = await prisma.user.findUnique({ where: { email } });
  if (!existing) {
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash: await argon2.hash(password),
        role: 'SUPER_ADMIN',
        status: 'ACTIVE',
        emailVerified: true,
      },
    });
    await prisma.adminUser.create({
      data: { userId: user.id, fullName: 'Super Admin', roleId: superAdminRole.id },
    });
    // Password intentionally not logged; reset it via the forgot-password flow or a secrets manager.
    console.log(`Super admin created: ${email}`);
  } else {
    console.log('Super admin already exists, skipping.');
  }

  console.log('Seed complete.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
