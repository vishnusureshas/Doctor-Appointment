export class AppError extends Error {
  constructor(
    public statusCode: number,
    public code: string,
    message: string,
    public errors: unknown[] = [],
  ) {
    super(message);
    this.name = 'AppError';
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export const Errors = {
  invalidCredentials: () => new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password'),
  accountSuspended: () => new AppError(403, 'ACCOUNT_SUSPENDED', 'Account is suspended'),
  accountNotVerified: () =>
    new AppError(403, 'ACCOUNT_NOT_VERIFIED', 'Please verify your email address before logging in'),
  accountInactive: () => new AppError(403, 'ACCOUNT_INACTIVE', 'Account is inactive'),
  forbidden: () => new AppError(403, 'FORBIDDEN', 'You do not have permission'),
  notFound: (what: string) => new AppError(404, 'NOT_FOUND', `${what} not found`),
  doctorNotVerified: () => new AppError(403, 'DOCTOR_NOT_VERIFIED', 'Doctor is not verified'),
  slotUnavailable: () => new AppError(409, 'SLOT_UNAVAILABLE', 'Selected slot is no longer available'),
  invalidTransition: () => new AppError(409, 'INVALID_STATUS_TRANSITION', 'Invalid status transition'),
  paymentFailed: () => new AppError(400, 'PAYMENT_FAILED', 'Payment failed'),
  refundFailed: () => new AppError(400, 'REFUND_FAILED', 'Refund failed'),
  validation: (errors: unknown[]) => new AppError(422, 'VALIDATION_ERROR', 'Validation failed', errors),
  accountExists: () =>
    new AppError(422, 'VALIDATION_ERROR', 'An account with this email already exists', [
      { path: ['email'], message: 'An account with this email already exists' },
    ]),
};
