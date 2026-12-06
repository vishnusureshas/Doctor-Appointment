import { describe, it, expect } from 'vitest';
import { zonedToUtc, apptInstant } from '../../src/utils/timezone';

describe('timezone (§41)', () => {
  it('converts IST wall-clock to UTC (IST = UTC+5:30)', () => {
    const d = zonedToUtc('2026-10-20', '09:00', 'Asia/Kolkata');
    expect(d.toISOString()).toBe('2026-10-20T03:30:00.000Z');
  });

  it('converts a US Eastern wall-clock to UTC (EDT = UTC-4)', () => {
    const d = zonedToUtc('2026-07-20', '09:00', 'America/New_York');
    expect(d.toISOString()).toBe('2026-07-20T13:00:00.000Z');
  });

  it('handles day-boundary shift (late IST time rolls to next UTC day)', () => {
    const d = zonedToUtc('2026-10-20', '02:00', 'Asia/Kolkata');
    expect(d.toISOString()).toBe('2026-10-19T20:30:00.000Z');
  });

  it('apptInstant uses the stored timezone', () => {
    const instant = apptInstant({
      appointmentDate: new Date('2026-10-20T00:00:00.000Z'),
      startTime: '09:00',
      timezone: 'Asia/Kolkata',
    });
    expect(instant.toISOString()).toBe('2026-10-20T03:30:00.000Z');
  });
});
