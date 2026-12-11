// Reusable query helpers (guide §40.2).

export const skipTake = (page: number, limit: number) => ({
  skip: (page - 1) * limit,
  take: limit,
});

// Parse and clamp untrusted pagination query params. Without clamping, a
// negative page produces a negative Prisma `skip` and a 500, and a huge page
// makes the database walk an enormous offset.
export function parsePagination(
  query: { page?: unknown; limit?: unknown },
  defaultLimit = 20,
  maxLimit = 100,
) {
  const page = Math.min(toPositiveInt(query.page, 1), 1_000_000);
  const limit = Math.min(toPositiveInt(query.limit, defaultLimit), maxLimit);
  return { page, limit, ...skipTake(page, limit) };
}

function toPositiveInt(value: unknown, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) && n >= 1 ? Math.trunc(n) : fallback;
}

// Whitelisted sort mapping — never interpolate raw client sort input.
export function buildOrderBy<T>(
  sort: string | undefined,
  whitelist: Record<string, T>,
  fallback: T,
): T {
  if (!sort) return fallback;
  const dir = sort.startsWith('-') ? 'desc' : 'asc';
  const field = sort.replace(/^-/, '');
  const mapped = whitelist[field];
  if (!mapped) return fallback;
  return mapped;
}
