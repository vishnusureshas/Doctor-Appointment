// Backend returns relative private-file URLs (e.g. /api/v1/files/...sig=...).
// Resolve them against the API origin before opening a new tab.
export function toApiAbsoluteUrl(path) {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  const base = import.meta.env.VITE_API_URL ?? '';
  try {
    return new URL(path, new URL(base).origin).toString();
  } catch {
    return path;
  }
}
