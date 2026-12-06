import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth';
import { refundService } from '../services/refund.service';
import { prisma } from '../config/prisma';
import { ok, paginate } from '../utils/response';
import { requireProfileId } from '../utils/request';
import { Errors } from '../utils/errors';

// Refunds (§22 / §49): patients can list and read their own refunds.
export const refundRoutes = Router();

refundRoutes.use(authenticate, requireRole('PATIENT'));

refundRoutes.get('/', async (req, res, next) => {
  try {
    const page = Number(req.query.page ?? 1) || 1;
    const limit = Math.min(Number(req.query.limit ?? 20) || 20, 100);
    const data = await refundService.list({ patientId: requireProfileId(req) }, page, limit);
    paginate(res, data, data.length, page, limit, 'Refunds');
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
