import type { RequestHandler } from 'express';
import { authService } from '../services/auth.service';
import { ok } from '../utils/response';
import { env } from '../config/env';
import { parseDurationMs } from '../utils/duration';

const REFRESH_COOKIE = 'refresh_token';
const SESSION_HINT_COOKIE = 'session_hint';
const REFRESH_MAX_AGE = parseDurationMs(env.JWT_REFRESH_TTL);

const refreshCookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  maxAge: REFRESH_MAX_AGE,
  path: '/api/v1/auth',
};

// Non-sensitive, readable hint: lets the SPA skip the boot refresh (and its
// noisy 401) when the visitor has never logged in. It contains no token.
const sessionHintCookieOptions = {
  httpOnly: false,
  secure: env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  maxAge: REFRESH_MAX_AGE,
  path: '/',
};

export const authController = {
  register:
    (kind: 'patient' | 'doctor'): RequestHandler =>
    async (req, res, next) => {
      try {
        if (kind === 'patient') await authService.registerPatient(req.body);
        else await authService.registerDoctor(req.body);
        ok(res, 'Registration successful. Please verify your account.', null, 201);
      } catch (e) {
        next(e);
      }
    },

  login: (async (req, res, next) => {
    try {
      const result = await authService.login(req.body.email, req.body.password, {
        ip: req.ip,
        userAgent: req.headers['user-agent'],
      });
      res.cookie(REFRESH_COOKIE, result.refreshToken, refreshCookieOptions);
      res.cookie(SESSION_HINT_COOKIE, '1', sessionHintCookieOptions);
      ok(res, 'Login successful', { accessToken: result.accessToken, user: result.user });
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  refresh: (async (req, res, next) => {
    try {
      const raw = req.cookies?.[REFRESH_COOKIE] ?? req.body?.refreshToken;
      // A guest has no session at all. Return a normal empty result instead of
      // 401 so the SPA can boot as guest without a console network error.
      if (!raw) {
        res.clearCookie(SESSION_HINT_COOKIE, { path: '/' });
        return ok(res, 'No active session', { accessToken: null });
      }
      const result = await authService.refresh(raw);
      res.cookie(REFRESH_COOKIE, result.refreshToken, refreshCookieOptions);
      res.cookie(SESSION_HINT_COOKIE, '1', sessionHintCookieOptions);
      ok(res, 'Token refreshed', { accessToken: result.accessToken });
    } catch (e) {
      res.clearCookie(SESSION_HINT_COOKIE, { path: '/' });
      next(e);
    }
  }) as RequestHandler,

  logout: (async (req, res, next) => {
    try {
      const raw = req.cookies?.[REFRESH_COOKIE];
      if (raw) await authService.logout(raw);
      res.clearCookie(REFRESH_COOKIE, { path: '/api/v1/auth' });
      res.clearCookie(SESSION_HINT_COOKIE, { path: '/' });
      ok(res, 'Logged out');
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  verifyEmail: (async (req, res, next) => {
    try {
      await authService.verifyEmail(req.body.token);
      ok(res, 'Email verified successfully');
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  forgotPassword: (async (req, res, next) => {
    try {
      await authService.requestPasswordReset(req.body.email);
      ok(res, 'If the account exists, a reset link has been sent.');
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  resetPassword: (async (req, res, next) => {
    try {
      await authService.resetPassword(req.body.token, req.body.password);
      ok(res, 'Password reset successful');
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,
};
