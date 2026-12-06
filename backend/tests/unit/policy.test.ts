import { describe, it, expect } from 'vitest';
import { calculateRefund } from '../../src/utils/refund';
import { assertTransition } from '../../src/utils/stateMachine';
import { Errors, AppError } from '../../src/utils/errors';

describe('refund policy (§22.1)', () => {
  const policy = { hours24: 100, hours12: 50 };

  it('full refund at >= 24h', () => {
    expect(calculateRefund(policy, 50000, 30)).toBe(50000);
    expect(calculateRefund(policy, 50000, 24)).toBe(50000);
  });

  it('half refund at 12–24h', () => {
    expect(calculateRefund(policy, 50000, 23)).toBe(25000);
    expect(calculateRefund(policy, 50000, 12)).toBe(25000);
  });

  it('no refund under 12h', () => {
    expect(calculateRefund(policy, 50000, 11)).toBe(0);
    expect(calculateRefund(policy, 50000, 0)).toBe(0);
    expect(calculateRefund(policy, 50000, -5)).toBe(0);
  });

  it('rounds to nearest integer', () => {
    expect(calculateRefund({ hours24: 100, hours12: 33 }, 999, 13)).toBe(330); // 329.67 -> 330
  });
});

describe('state machine (§20.6)', () => {
  it('allows valid transitions', () => {
    expect(() => assertTransition('CONFIRMED', 'COMPLETED')).not.toThrow();
    expect(() => assertTransition('CONFIRMED', 'CANCELLED_BY_PATIENT')).not.toThrow();
    expect(() => assertTransition('PENDING_PAYMENT', 'CONFIRMED')).not.toThrow();
  });

  it('rejects invalid transitions', () => {
    expect(() => assertTransition('COMPLETED', 'CONFIRMED')).toThrowError(AppError);
    expect(() => assertTransition('CANCELLED_BY_PATIENT', 'CONFIRMED')).toThrowError(AppError);
    try {
      assertTransition('COMPLETED', 'CONFIRMED');
    } catch (e) {
      expect((e as AppError).code).toBe('INVALID_STATUS_TRANSITION');
      expect((e as AppError).statusCode).toBe(409);
    }
  });
});

describe('error codes (§11.2)', () => {
  it('maps slotUnavailable to 409 SLOT_UNAVAILABLE', () => {
    const e = Errors.slotUnavailable();
    expect(e.statusCode).toBe(409);
    expect(e.code).toBe('SLOT_UNAVAILABLE');
  });
});
