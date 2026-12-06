import type { RequestHandler } from 'express';
import { ZodSchema } from 'zod';
import { Errors } from '../utils/errors';

type Target = 'body' | 'query' | 'params';

export const validate =
  (schema: ZodSchema, target: Target = 'body'): RequestHandler =>
  (req, _res, next) => {
    const result = schema.safeParse(req[target]);
    if (!result.success) {
      return next(Errors.validation(result.error.issues));
    }
    req[target] = result.data as never;
    next();
  };
