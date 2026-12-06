import type { Request } from 'express';
import { Errors } from './errors';

export const requireAuth = (req: Request) => {
  if (!req.auth) throw Errors.forbidden();
  return req.auth;
};

export const requireProfileId = (req: Request): string => {
  const id = requireAuth(req).profileId;
  if (!id) throw Errors.forbidden();
  return id;
};
