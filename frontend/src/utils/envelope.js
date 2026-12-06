// Backend envelope helpers (plan §8.1):
//   success      -> { success, message, data }
//   paginated    -> { success, message, data: [...], pagination: {...} }
export const unwrap = (res) => res?.data ?? null;

export const unwrapList = (res) => ({
  items: res?.data ?? [],
  pagination: res?.pagination ?? { page: 1, limit: 20, total: 0, totalPages: 0 },
});
