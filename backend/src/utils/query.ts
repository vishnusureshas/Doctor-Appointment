// Reusable query helpers (guide §40.2).

export const skipTake = (page: number, limit: number) => ({
  skip: (page - 1) * limit,
  take: limit,
});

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
