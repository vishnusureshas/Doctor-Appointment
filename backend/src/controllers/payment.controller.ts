import type { RequestHandler } from 'express';
import { paymentService } from '../services/payment.service';
import { ok } from '../utils/response';
import { requireAuth, requireProfileId } from '../utils/request';

export const paymentController = {
  createOrder: (async (req, res, next) => {
    try {
      ok(res, 'Payment order created', await paymentService.createOrder(requireProfileId(req), req.body.paymentId));
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  verify: (async (req, res, next) => {
    try {
      const appointmentId = await paymentService.verify(
        requireProfileId(req),
        req.body.paymentId,
        { txnId: req.body.txnId, signature: req.body.signature },
      );
      ok(res, 'Payment verified. Appointment confirmed.', { appointmentId });
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  // Webhook (guide §21.4) — signature over the RAW body; route mounted with
  // express.raw() in app.ts before the JSON parser.
  handleWebhook: (async (req, res, next) => {
    try {
      // express.raw() gives us the exact bytes for signature verification;
      // parse them ourselves for event routing.
      const raw: Buffer = Buffer.isBuffer(req.body)
        ? req.body
        : Buffer.from(JSON.stringify(req.body ?? {}));
      let parsed: Record<string, unknown> = {};
      try {
        parsed = JSON.parse(raw.toString('utf8')) as Record<string, unknown>;
      } catch {
        return res
          .status(400)
          .json({ success: false, message: 'Invalid JSON payload', code: 'VALIDATION_ERROR', errors: [] });
      }
      const signature = String(
        req.headers['x-razorpay-signature'] ?? req.headers['x-gateway-signature'] ?? '',
      );
      const eventId = String(req.headers['x-razorpay-event-id'] ?? '');
      const result = await paymentService.handleWebhook(raw, parsed, signature, eventId);
      res.status(200).json({ success: true, ...result });
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,

  getOne: (async (req, res, next) => {
    try {
      ok(res, 'Payment', await paymentService.getForActor(req.params.id, requireAuth(req)));
    } catch (e) {
      next(e);
    }
  }) as RequestHandler,
};
