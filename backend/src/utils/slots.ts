import { env } from '../config/env';

// Slot generation utilities (guide §19.1).

export interface Interval {
  start: string; // "HH:mm"
  end: string; // "HH:mm"
}

const toMinutes = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

const toHHmm = (mins: number) =>
  `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;

// Generate fixed-length slots between start and end, excluding breaks.
export function generateSlots(
  start: string,
  end: string,
  duration: number,
  breaks: Interval[],
): Interval[] {
  const slots: Interval[] = [];
  let cur = toMinutes(start);
  const stop = toMinutes(end);

  while (cur + duration <= stop) {
    const s = cur;
    const e = cur + duration;
    const overlapsBreak = breaks.some((b) => s < toMinutes(b.end) && e > toMinutes(b.start));
    if (!overlapsBreak) slots.push({ start: toHHmm(s), end: toHHmm(e) });
    cur += duration;
  }
  return slots;
}

// Default slot length in minutes (env DEFAULT_SLOT_DURATION, §3).
export const defaultSlotDuration = () => env.DEFAULT_SLOT_DURATION;

// "09:40" + 20 -> "10:00"; wraps past midnight ("23:50" + 20 -> "00:10").
export function addMinutes(time: string, minutes: number): string {
  const [h, m] = time.split(':').map(Number);
  const total = (h * 60 + m + minutes) % (24 * 60);
  return toHHmm(total);
}
