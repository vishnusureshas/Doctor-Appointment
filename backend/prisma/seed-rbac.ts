import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { bootstrapSuperAdminFromEnv, ensureAdminRbac } from './rbacSeed';

const prisma = new PrismaClient();

async function main() {
  await ensureAdminRbac(prisma);
  console.log('Admin RBAC roles and permissions seeded.');
  await bootstrapSuperAdminFromEnv(prisma);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
