import { execSync } from 'child_process';
import { PrismaClient } from '@prisma/client';
import { URL } from 'url';

// Global test setup: provision an isolated `doctor_appt_test` database and
// apply all migrations (including the partial unique booking index from §10.2,
// which the concurrency tests depend on). Runs once before the suite.

const TEST_DB = 'doctor_appt_test';

export default async function globalSetup() {
  const devUrl = process.env.DATABASE_URL!;
  const adminUrl = new URL(devUrl);
  adminUrl.pathname = '/postgres'; // maintenance DB for CREATE/DROP DATABASE
  const testUrl = new URL(devUrl);
  testUrl.pathname = `/${TEST_DB}`;

  const admin = new PrismaClient({ datasources: { db: { url: adminUrl.toString() } } });
  try {
    // Terminate lingering connections so DROP succeeds on re-runs.
    await admin.$executeRawUnsafe(
      `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${TEST_DB}' AND pid <> pg_backend_pid()`,
    ).catch(() => undefined);
    await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS ${TEST_DB}`);
    await admin.$executeRawUnsafe(`CREATE DATABASE ${TEST_DB}`);
  } finally {
    await admin.$disconnect();
  }

  // Apply the full migration chain to the fresh test DB (idempotent, and it
  // includes the raw SQL partial unique index that `db push` would skip).
  execSync('npx prisma migrate deploy', {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: testUrl.toString() },
  });
}
