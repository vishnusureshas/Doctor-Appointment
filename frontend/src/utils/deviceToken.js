// Stable per-browser device token used for push registration.
//
// A real deployment swaps this for the FCM/APNs token obtained by a service
// worker; the backend contract is the same (POST /notifications/device-tokens).
const STORAGE_KEY = 'device_push_token';

export function getDeviceToken() {
  try {
    const existing = localStorage.getItem(STORAGE_KEY);
    if (existing) return existing;
    const id =
      globalThis.crypto?.randomUUID?.() ??
      `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const token = `web_${id}`;
    localStorage.setItem(STORAGE_KEY, token);
    return token;
  } catch {
    return '';
  }
}
