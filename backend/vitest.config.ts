import { defineConfig } from 'vitest/config';
import 'dotenv/config';
import { URL } from 'url';

// Tests run against a dedicated database (doctor_appt_test) so they never
// touch dev data. Compute the test URL from the configured DATABASE_URL.
const devUrl = process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/doctor_appt?schema=public';
const testUrl = new URL(devUrl);
testUrl.pathname = '/doctor_appt_test';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    globalSetup: ['./tests/setup/globalSetup.ts'],
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: testUrl.toString(),
      JWT_ACCESS_SECRET: 'test_access_secret_min_16_chars',
      JWT_REFRESH_SECRET: 'test_refresh_secret_min_16_chars',
      PAYMENT_WEBHOOK_SECRET: 'test_webhook_secret',
      // Keep background workers off during tests; the reminder path is
      // exercised directly where needed.
      ENABLE_JOBS: 'false',
      LOG_LEVEL: 'silent',
    },
    // Serialize test files: they share one database, and parallel workers
    // would contend on the same tables / partial unique index.
    fileParallelism: false,
    pool: 'forks',
    testTimeout: 30000,
    hookTimeout: 60000,
  },
});
