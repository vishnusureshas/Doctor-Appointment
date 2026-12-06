// Refund calculation (guide §22.1).

export interface RefundPolicy {
  hours24: number; // percent refund when >= 24h before appointment
  hours12: number; // percent refund when >= 12h before appointment
}

export function calculateRefund(policy: RefundPolicy, amount: number, hoursToAppt: number) {
  if (hoursToAppt >= 24) return Math.round((amount * policy.hours24) / 100);
  if (hoursToAppt >= 12) return Math.round((amount * policy.hours12) / 100);
  return 0;
}
