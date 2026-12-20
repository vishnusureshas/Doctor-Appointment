import { Prisma } from '@prisma/client';
import type { ErrorRequestHandler } from 'express';
import multer from 'multer';
import { AppError } from '../utils/errors';
import { logger } from '../config/logger';

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    res.locals.code = err.code;
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
      code: err.code,
      errors: err.errors,
    });
  }

  // Multer upload errors (§35) -> 422, not 500.
  if (err instanceof multer.MulterError) {
    const message = err.code === 'LIMIT_FILE_SIZE' ? 'File exceeds the 5MB limit' : err.message;
    return res.status(422).json({
      success: false,
      message,
      code: 'VALIDATION_ERROR',
      errors: [{ path: ['file'], message }],
    });
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      const target = (err.meta?.target as string[])?.join(',') ?? 'field';
      return res.status(409).json({
        success: false,
        message: `Duplicate value for ${target}`,
        code: 'CONFLICT',
        errors: [],
      });
    }
    if (err.code === 'P2025') {
      return res.status(404).json({
        success: false,
        message: 'Resource not found',
        code: 'NOT_FOUND',
        errors: [],
      });
    }
    if (err.code === 'P2023') {
      return res.status(422).json({
        success: false,
        message: 'Invalid identifier',
        code: 'VALIDATION_ERROR',
        errors: [],
      });
    }
  }

  logger.error({ err }, 'Unhandled error');
  return res.status(500).json({
    success: false,
    message: 'Internal server error',
    code: 'INTERNAL_ERROR',
    errors: [],
  });
};
