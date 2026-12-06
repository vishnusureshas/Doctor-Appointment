import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('react-hot-toast', () => ({
  default: { error: vi.fn(), success: vi.fn() },
}));

import toast from 'react-hot-toast';
import { unwrap, unwrapList } from '../src/utils/envelope';
import { handleApiError } from '../src/utils/errors';

describe('envelope helpers (plan §8.1)', () => {
  it('unwrap returns data for single items', () => {
    expect(unwrap({ success: true, data: { id: 1 } })).toEqual({ id: 1 });
    expect(unwrap(null)).toBeNull();
  });

  it('unwrapList returns items plus default pagination when missing', () => {
    const paged = unwrapList({
      success: true,
      data: [{ id: 1 }],
      pagination: { page: 2, limit: 10, total: 11, totalPages: 2 },
    });
    expect(paged.items).toHaveLength(1);
    expect(paged.pagination.page).toBe(2);

    const bare = unwrapList(undefined);
    expect(bare.items).toEqual([]);
    expect(bare.pagination).toEqual({ page: 1, limit: 20, total: 0, totalPages: 0 });
  });
});

describe('handleApiError (plan §8.2)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('maps known backend codes to friendly toasts', () => {
    const code = handleApiError({ code: 'SLOT_UNAVAILABLE', message: 'raw' });
    expect(code).toBe('SLOT_UNAVAILABLE');
    expect(toast.error).toHaveBeenCalledWith('That slot was just taken — pick another.');
  });

  it('falls back to the server message for unknown codes', () => {
    handleApiError({ code: 'MYSTERY', message: 'Server said no' });
    expect(toast.error).toHaveBeenCalledWith('Server said no');
  });

  it('distributes 422 field errors to the form and still toasts', () => {
    const setFieldErrors = vi.fn();
    handleApiError(
      {
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        errors: [{ path: ['endTime'], message: 'startTime must be before endTime' }],
      },
      { setFieldErrors },
    );
    expect(setFieldErrors).toHaveBeenCalledWith('endTime', 'startTime must be before endTime');
    expect(toast.error).toHaveBeenCalledWith('Validation failed');
  });
});
