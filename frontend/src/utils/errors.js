import toast from 'react-hot-toast';

// Backend error `code` -> friendly toast (plan §8.2). Field-level 422 errors
// are also pushed onto the form via setFieldErrors when provided.
const TOAST = {
  SLOT_UNAVAILABLE: 'That slot was just taken — pick another.',
  INVALID_STATUS_TRANSITION: 'That action is not allowed in the current status.',
  LEAVE_CONFLICT: 'Leave overlaps existing appointments.',
  COUPON_INVALID: 'Coupon code is not valid.',
  COUPON_EXPIRED: 'Coupon expired.',
  COUPON_EXHAUSTED: 'Coupon usage limit reached.',
  COUPON_USER_LIMIT: 'You already used this coupon.',
  CANCELLATION_NOT_ALLOWED: 'Too late to cancel — see policy.',
  JOIN_WINDOW_CLOSED: 'The consultation room opens 10 minutes before the slot.',
  MAINTENANCE_MODE: 'We are under maintenance – try again shortly.',
  AVAILABILITY_CONFLICT: 'This window overlaps an existing availability window.',
  BLOCK_CONFLICT: 'This block overlaps an existing blocked window.',
  ALREADY_VERIFIED: 'Your profile is already verified.',
  ALREADY_PUBLISHED: 'Published prescriptions cannot be edited.',
  NOT_YET_NO_SHOW: 'No-show can only be marked 15 minutes after the slot ends.',
  NOT_VIDEO_APPOINTMENT: 'This is not a video appointment.',
  INVALID_TRANSITION: 'That action is not allowed in the current status.',
  REVIEW_EXISTS: 'A review already exists for this appointment.',
  REVIEW_NOT_ELIGIBLE: 'Only completed appointments can be reviewed.',
  REVIEW_REPORT_OWN: 'You cannot report your own review.',
  REVIEW_REPORT_NOT_ALLOWED: 'Only visible reviews can be reported.',
  REFUND_NOT_ELIGIBLE: 'This appointment is not eligible for a refund.',
  ACCOUNT_INACTIVE: 'This account is inactive. Contact support for help.',
  PAYOUT_CURRENCY_MISMATCH: 'Earnings use multiple currencies; run payouts per currency.',
  RATE_LIMITED: 'Too many requests — wait a moment and try again.',
};

export function handleApiError(error, { setFieldErrors } = {}) {
  const code = error?.code ?? 'INTERNAL_ERROR';
  if (Array.isArray(error?.errors) && setFieldErrors) {
    for (const e of error.errors) {
      const path = Array.isArray(e.path) ? e.path.join('.') : '_';
      setFieldErrors(path, e.message);
    }
  }
  toast.error(TOAST[code] ?? error?.message ?? 'Something went wrong');
  return code;
}
