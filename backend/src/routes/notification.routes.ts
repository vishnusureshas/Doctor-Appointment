import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { notificationService } from '../services/notification.service';
import { paginate } from '../utils/response';
import { Errors } from '../utils/errors';

const deviceTokenSchema = z.object({
  token: z.string().min(10).max(4096),
  platform: z.enum(['ANDROID', 'IOS', 'WEB']).optional(),
  userAgent: z.string().max(255).optional(),
});

export const notificationRoutes = Router();

notificationRoutes.use(authenticate);

notificationRoutes.post(
  '/device-tokens',
  validate(deviceTokenSchema),
  async (req, res, next) => {
    try {
      const auth = req.auth!;
      const row = await notificationService.registerDeviceToken({
        userId: auth.userId,
        token: req.body.token,
        platform: req.body.platform,
        userAgent: req.body.userAgent ?? req.get('user-agent') ?? undefined,
      });
      res.status(201).json({ success: true, message: 'Device token registered', data: row });
    } catch (e) {
      next(e);
    }
  },
);

notificationRoutes.delete('/device-tokens/:token', async (req, res, next) => {
  try {
    const count = await notificationService.unregisterDeviceToken(
      req.auth!.userId,
      req.params.token,
    );
    if (!count) throw Errors.notFound('Device token');
    res.json({ success: true, message: 'Device token removed', data: { count } });
  } catch (e) {
    next(e);
  }
});

notificationRoutes.get('/', async (req, res, next) => {
  try {
    const auth = req.auth!;
    const page = Number(req.query.page ?? 1) || 1;
    const limit = Math.min(Number(req.query.limit ?? 20) || 20, 100);
    const unreadOnly = req.query.unread === 'true';
    const { data, total } = await notificationService.list(auth.userId, page, limit, unreadOnly);
    paginate(res, data, total, page, limit, 'Notifications');
  } catch (e) {
    next(e);
  }
});

notificationRoutes.patch('/:id/read', async (req, res, next) => {
  try {
    const row = await notificationService.markRead(req.auth!.userId, req.params.id);
    if (!row) throw Errors.notFound('Notification');
    res.json({ success: true, message: 'Notification marked read', data: row });
  } catch (e) {
    next(e);
  }
});

notificationRoutes.patch('/read-all', async (req, res, next) => {
  try {
    const count = await notificationService.markAllRead(req.auth!.userId);
    res.json({ success: true, message: 'All notifications marked read', data: { count } });
  } catch (e) {
    next(e);
  }
});
