import type { RequestHandler } from 'express';
import { logger } from '../config/logger';

export const requestLogger: RequestHandler = (req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    logger.info({
      request_id: req.id,
      ip: req.clientIp,
      method: req.method,
      path: req.originalUrl,
      status: res.statusCode,
      duration: Date.now() - start,
      user_id: req.auth?.userId,
      error_code: res.statusCode >= 400 ? (res.locals.code as string | undefined) : undefined,
    });
  });
  next();
};
