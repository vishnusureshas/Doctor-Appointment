export function formatMoney(minorUnits, currency = 'USD') {
  const amount = (Number(minorUnits) || 0) / 100;
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(amount);
  } catch {
    return amount.toFixed(2);
  }
}

// `toLocaleDateString` rejects clock options ("Can't set option timeStyle for
// date formats"), so any call that asks for a time must use `toLocaleString`.
const TIME_OPTIONS = ['timeStyle', 'hour', 'minute', 'second', 'fractionalSecondDigits', 'dayPeriod'];

export function formatDate(value, options) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const resolved = options ?? { year: 'numeric', month: 'short', day: 'numeric' };
  const wantsTime = TIME_OPTIONS.some((key) => resolved[key] !== undefined);
  return wantsTime
    ? date.toLocaleString(undefined, resolved)
    : date.toLocaleDateString(undefined, resolved);
}

export function formatRating(value) {
  return (Number(value) || 0).toFixed(1);
}

export function toDateInputValue(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function nextDays(count) {
  return Array.from({ length: count }, (_, index) => {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() + index);
    return toDateInputValue(date);
  });
}
