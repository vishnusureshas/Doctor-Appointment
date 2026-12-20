import { prisma } from '../config/prisma';
import { logger } from '../config/logger';
import { indexAllDoctors } from '../services/ai/indexing.service';

async function main() {
  const force = process.argv.includes('--all');
  const result = await indexAllDoctors({ force });
  if (result.disabled) {
    logger.warn('AI indexing skipped: set AI_ENABLED=true, AI_PROVIDER=gemini, and GEMINI_API_KEY');
  } else {
    logger.info(result, 'AI doctor indexing complete');
  }
  if (result.failed > 0) process.exitCode = 1;
}

main()
  .catch((error) => {
    logger.error(`AI indexing failed: ${(error as Error).message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
