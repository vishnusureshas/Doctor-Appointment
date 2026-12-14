import { Errors } from './errors';

// Appointment state machine (guide §20.6 / doc §21, §92).

const ALLOWED: Record<string, string[]> = {
  PENDING_PAYMENT: ['CONFIRMED', 'EXPIRED', 'CANCELLED_BY_ADMIN'],
  CONFIRMED: [
    'RESCHEDULED',
    'CANCELLED_BY_PATIENT',
    'CANCELLED_BY_DOCTOR',
    'CANCELLED_BY_ADMIN',
    'COMPLETED',
    'NO_SHOW',
  ],
  RESCHEDULED: ['CONFIRMED'],
  CANCELLED_BY_PATIENT: [],
  CANCELLED_BY_DOCTOR: [],
  CANCELLED_BY_ADMIN: [],
  COMPLETED: [],
  NO_SHOW: [],
  EXPIRED: [],
};

export function assertTransition(from: string, to: string) {
  if (!ALLOWED[from]?.includes(to)) throw Errors.invalidTransition();
}

export const isTerminal = (status: string) => ALLOWED[status]?.length === 0;
