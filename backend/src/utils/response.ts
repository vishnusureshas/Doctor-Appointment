import type { Response } from 'express';

export const ok = (res: Response, message: string, data: unknown = null, status = 200) =>
  res.status(status).json({ success: true, message, data });

export const fail = (
  res: Response,
  status: number,
  message: string,
  code: string,
  errors: unknown[] = [],
) => res.status(status).json({ success: false, message, code, errors });

// Standard paginated list response (guide §40.1).
export function paginate<T>(
  res: Response,
  data: T[],
  total: number,
  page: number,
  limit: number,
  message = 'OK',
) {
  return res.json({
    success: true,
    message,
    data,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
}
