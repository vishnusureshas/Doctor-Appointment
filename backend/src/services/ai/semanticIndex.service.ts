import { env } from '../../config/env';
import { prisma } from '../../config/prisma';

export interface DoctorVector {
  embedding: number[];
  model: string;
  dimensions: number;
  cachedAt: number;
}

const cache = new Map<string, DoctorVector>();

function isFresh(entry: DoctorVector) {
  return Date.now() - entry.cachedAt <= env.AI_INDEX_CACHE_TTL_SECONDS * 1000;
}

export function invalidateSemanticIndex(doctorId?: string) {
  if (doctorId) cache.delete(doctorId);
  else cache.clear();
}

export async function getDoctorEmbeddings(doctorIds: string[]) {
  const result = new Map<string, DoctorVector>();
  const missing: string[] = [];

  for (const id of new Set(doctorIds)) {
    const entry = cache.get(id);
    if (entry && isFresh(entry)) result.set(id, entry);
    else {
      cache.delete(id);
      missing.push(id);
    }
  }

  if (missing.length) {
    const rows = await prisma.doctorEmbedding.findMany({
      where: { doctorId: { in: missing } },
      select: { doctorId: true, embedding: true, model: true, dimensions: true },
    });
    const now = Date.now();
    for (const row of rows) {
      const entry: DoctorVector = {
        embedding: row.embedding,
        model: row.model,
        dimensions: row.dimensions,
        cachedAt: now,
      };
      cache.set(row.doctorId, entry);
      result.set(row.doctorId, entry);
    }
  }

  return result;
}

export async function getDoctorEmbedding(doctorId: string) {
  const entries = await getDoctorEmbeddings([doctorId]);
  return entries.get(doctorId) ?? null;
}
