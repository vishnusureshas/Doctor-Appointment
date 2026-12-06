import { describe, it, expect } from 'vitest';
import { generateSlots, addMinutes, defaultSlotDuration } from '../../src/utils/slots';

describe('slots (§19.1)', () => {
  it('generates fixed-length slots across a window', () => {
    const slots = generateSlots('09:00', '12:00', 20, []);
    expect(slots).toHaveLength(9); // 09:00..11:40
    expect(slots[0]).toEqual({ start: '09:00', end: '09:20' });
    expect(slots[slots.length - 1]).toEqual({ start: '11:40', end: '12:00' });
  });

  it('drops slots that overlap a break', () => {
    const slots = generateSlots('09:00', '12:00', 20, [{ start: '10:00', end: '10:40' }]);
    const starts = slots.map((s) => s.start);
    expect(starts).not.toContain('10:00');
    expect(starts).not.toContain('10:20');
    expect(starts).toContain('09:40');
    expect(starts).toContain('10:40');
  });

  it('drops the trailing remainder that does not fit', () => {
    // 09:00 -> 09:50 is 50 min; two full 20-min slots fit (09:00, 09:20),
    // and the trailing 10-min remainder is dropped.
    const slots = generateSlots('09:00', '09:50', 20, []);
    expect(slots.map((s) => s.start)).toEqual(['09:00', '09:20']);
  });

  it('addMinutes wraps past midnight', () => {
    expect(addMinutes('09:40', 20)).toBe('10:00');
    expect(addMinutes('23:50', 20)).toBe('00:10');
  });

  it('defaultSlotDuration reflects env default of 20', () => {
    expect(defaultSlotDuration()).toBe(20);
  });
});
