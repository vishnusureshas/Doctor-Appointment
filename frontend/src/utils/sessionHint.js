const HINT_COOKIE = 'session_hint';
const MAX_AGE = 30 * 24 * 60 * 60;
const isSecure = typeof window !== 'undefined' && window.location.protocol === 'https:';

// Non-sensitive hint set by the backend on login/refresh. It lets the SPA skip
// the boot refresh (and the console 401 it causes) when nobody ever logged in.
export function hasSessionHint() {
  if (typeof document === 'undefined') return false;
  return document.cookie.split('; ').includes(`${HINT_COOKIE}=1`);
}

export function markSessionHint() {
  if (typeof document === 'undefined') return;
  const secure = isSecure ? '; Secure' : '';
  document.cookie = `${HINT_COOKIE}=1; Max-Age=${MAX_AGE}; path=/; SameSite=Lax${secure}`;
}

export function clearSessionHint() {
  if (typeof document === 'undefined') return;
  const secure = isSecure ? '; Secure' : '';
  document.cookie = `${HINT_COOKIE}=; Max-Age=0; path=/; SameSite=Lax${secure}`;
}
