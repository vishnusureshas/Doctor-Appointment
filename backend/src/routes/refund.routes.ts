import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { refundService } from '../services/refund.service';
import { prisma } from '../config/prisma';
import { ok, paginate } from '../utils/response';
import { parsePagination } from '../utils/query';
import { requireAuth, requireProfileId } from '../utils/request';
import { Errors } from '../utils/errors';
import { requestRefundSchema } from '../validators/refund.schema';

// Refunds (§22 / §49): patients can request, list and read their own refunds.
export const refundRoutes = Router();

refundRoutes.use(authenticate, requireRole('PATIENT'));

refundRoutes.post('/request', validate(requestRefundSchema), async (req, res, next) => {
  try {
    const refund = await refundService.requestRefund(
      requireProfileId(req),
      requireAuth(req).userId,
      req.body,
    );
    ok(res, 'Refund requested', refund, 201);
  } catch (e) {
    next(e);
  }
});

refundRoutes.get('/', async (req, res, next) => {
  try {
    const { page, limit } = parsePagination(req.query);
    const { data, total } = await refundService.list(
      { patientId: requireProfileId(req) },
      page,
      limit,
    );
    paginate(res, data, total, page, limit, 'Refunds');
  } catch (e) {
    next(e);
  }
});

refundRoutes.get('/:id', async (req, res, next) => {
  try {
    const refund = await prisma.refund.findUnique({
      where: { id: req.params.id },
      include: { payment: { select: { patientId: true } } },
    });
    if (!refund || refund.payment.patientId !== requireProfileId(req)) {
      throw Errors.notFound('Refund');
    }
    const { payment: _payment, ...rest } = refund;
    ok(res, 'Refund', rest);
  } catch (e) {
    next(e);
  }
});
