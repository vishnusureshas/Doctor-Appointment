import { describe, it, expect } from 'vitest';
import {
  fetchPayoutStatus,
  mapPayoutStatus,
  payoutViaGateway,
} from '../../src/utils/payoutGateway';

describe('payout gateway helpers (§30)', () => {
  it('maps provider payout states onto the local lifecycle', () => {
    expect(mapPayoutStatus('processed')).toBe('PAID');
    expect(mapPayoutStatus('processing')).toBe('PROCESSING');
    expect(mapPayoutStatus('queued')).toBe('PROCESSING');
    expect(mapPayoutStatus('failed')).toBe('FAILED');
    expect(mapPayoutStatus('reversed')).toBe('FAILED');
  });

  it('settles manual payouts without an external transfer', async () => {
    const result = await payoutViaGateway({
      doctorId: 'doctor_1',
      amount: 45000,
      currency: 'INR',
      referenceId: 'payout_test_1',
    });
    expect(result).toMatchObject({ status: 'PAID', simulated: true });
    expect(result.payoutId).toContain('manual_');
  });

  it('returns the settled state for a manual payout lookup', async () => {
    const result = await fetchPayoutStatus('manual_payout_test_1');
    expect(result).toMatchObject({ status: 'PAID', simulated: true });
  });
});
