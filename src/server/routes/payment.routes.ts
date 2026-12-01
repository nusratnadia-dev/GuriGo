import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { db } from '../db/client.ts';
import { requireAuth, requireVerified, type AuthRequest } from '../middleware/auth.ts';
import {
  createPendingBookingFromTrip,
  finalizeBkashCallback,
  finalizeNagadCallback,
  finalizeSslcommerzCallback,
  getOwnedBookingWithTransactions,
  getPaymentMethodsStatus,
  initiateBookingPayment,
  PaymentConfigError,
  PaymentConflictError,
} from '../services/payments/payment.service.ts';

export const paymentRouter = Router();

function resolvePublicBaseUrl(req: Request): string {
  const configured = (process.env.APP_URL || process.env.FRONTEND_URL || '').trim();
  if (configured) return configured.replace(/\/$/, '');
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
  const host = req.headers['x-forwarded-host'] || req.get('host') || 'localhost:3000';
  return `${proto}://${host}`;
}

function buildFrontendCheckoutRedirect(params: {
  bookingId: number | null;
  outcome: string;
}): string {
  const base = (process.env.FRONTEND_URL || process.env.APP_URL || '').trim().replace(/\/$/, '');
  const path = params.bookingId
    ? `/dashboard/checkout/${params.bookingId}?payment=${encodeURIComponent(params.outcome.toLowerCase())}`
    : `/dashboard/my-bookings?payment=${encodeURIComponent(params.outcome.toLowerCase())}`;
  return base ? `${base}${path}` : path;
}

// Available payment methods & live configuration status (never returns credentials)
paymentRouter.get('/methods', requireAuth, (_req, res) => {
  return res.json({ methods: getPaymentMethodsStatus() });
});

// Create or reuse a server-verified PENDING_PAYMENT booking from a saved trip
paymentRouter.post('/bookings', requireAuth, requireVerified, async (req: AuthRequest, res: Response) => {
  try {
    const tripId = Number(req.body?.tripId);
    if (!Number.isInteger(tripId) || tripId <= 0) {
      return res.status(400).json({ error: 'A valid tripId is required.' });
    }
    const booking = await createPendingBookingFromTrip({
      userId: req.user!.id,
      tripId,
    });
    return res.status(201).json({ booking });
  } catch (error: any) {
    const msg = error?.message || 'Unable to prepare booking.';
    const status = msg.includes('not found') ? 404 : 400;
    return res.status(status).json({ error: msg });
  }
});

// Get booking + payment transaction status & history (strict ownership)
paymentRouter.get('/bookings/:bookingId/status', requireAuth, requireVerified, async (req: AuthRequest, res: Response) => {
  try {
    const bookingId = Number(req.params.bookingId);
    if (!Number.isInteger(bookingId) || bookingId <= 0) {
      return res.status(400).json({ error: 'Invalid booking ID.' });
    }
    const booking = await getOwnedBookingWithTransactions(bookingId, req.user!.id);
    if (!booking) {
      return res.status(404).json({ error: 'Booking not found or access denied.' });
    }
    return res.json({ booking, methods: getPaymentMethodsStatus() });
  } catch (error) {
    console.error('Get booking payment status error:', error);
    return res.status(500).json({ error: 'Unable to load payment status.' });
  }
});

const initiateSchema = z.object({
  bookingId: z.coerce.number().int().positive(),
  paymentMethod: z.enum(['BKASH', 'NAGAD', 'CARD']),
});

// Initiate real gateway payment session
paymentRouter.post('/initiate', requireAuth, requireVerified, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = initiateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Valid bookingId and paymentMethod are required.',
      });
    }

    const userRow = await db.queryOne<{ phone: string | null; home_city: string | null }>(
      'SELECT phone, home_city FROM users WHERE id = ?',
      [req.user!.id]
    );

    const result = await initiateBookingPayment({
      userId: req.user!.id,
      userName: req.user!.fullName,
      userEmail: req.user!.email,
      userPhone: userRow?.phone || null,
      userCity: userRow?.home_city || null,
      bookingId: parsed.data.bookingId,
      paymentMethod: parsed.data.paymentMethod,
      baseUrl: resolvePublicBaseUrl(req),
    });

    return res.json(result);
  } catch (error: any) {
    if (error instanceof PaymentConfigError) {
      return res.status(503).json({
        error: error.message,
        code: 'PAYMENT_GATEWAY_NOT_CONFIGURED',
        missingEnvVars: error.missingEnvVars,
      });
    }
    if (error instanceof PaymentConflictError) {
      return res.status(409).json({ error: error.message });
    }
    const msg = error?.message || 'Unable to initiate payment.';
    return res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
  }
});

// ============================================================================
// GATEWAY CALLBACKS & IPN (SERVER-TO-SERVER VERIFIED ONLY)
// ============================================================================

async function handleSslcommerzBrowserCallback(
  req: Request,
  res: Response,
  mode: 'success' | 'fail' | 'cancel'
) {
  try {
    const payload = { ...(req.query || {}), ...(req.body || {}) } as Record<string, any>;
    const tranId = String(payload.tran_id || '').trim();
    const valId = payload.val_id ? String(payload.val_id).trim() : undefined;

    const result = await finalizeSslcommerzCallback({
      mode,
      tranId,
      valId,
      rawPayload: payload,
    });

    return res.redirect(
      302,
      buildFrontendCheckoutRedirect({ bookingId: result.bookingId, outcome: result.outcome })
    );
  } catch (error) {
    console.error(`SSLCOMMERZ ${mode} callback error:`, error);
    return res.redirect(302, buildFrontendCheckoutRedirect({ bookingId: null, outcome: 'FAILED' }));
  }
}

paymentRouter.all('/callbacks/sslcommerz/success', (req, res) =>
  handleSslcommerzBrowserCallback(req, res, 'success')
);
paymentRouter.all('/callbacks/sslcommerz/fail', (req, res) =>
  handleSslcommerzBrowserCallback(req, res, 'fail')
);
paymentRouter.all('/callbacks/sslcommerz/cancel', (req, res) =>
  handleSslcommerzBrowserCallback(req, res, 'cancel')
);

paymentRouter.post('/callbacks/sslcommerz/ipn', async (req: Request, res: Response) => {
  try {
    const payload = (req.body || {}) as Record<string, any>;
    const tranId = String(payload.tran_id || '').trim();
    const valId = payload.val_id ? String(payload.val_id).trim() : undefined;
    const statusRaw = String(payload.status || '').toUpperCase();
    const mode =
      statusRaw === 'CANCELLED' ? 'cancel' : statusRaw === 'FAILED' ? 'fail' : 'ipn';

    const result = await finalizeSslcommerzCallback({
      mode,
      tranId,
      valId,
      rawPayload: payload,
    });

    return res.status(200).json({ received: true, status: result.outcome });
  } catch (error) {
    console.error('SSLCOMMERZ IPN error:', error);
    return res.status(500).json({ error: 'IPN processing error.' });
  }
});

paymentRouter.get('/callbacks/bkash', async (req: Request, res: Response) => {
  try {
    const payload = (req.query || {}) as Record<string, any>;
    const result = await finalizeBkashCallback({
      tranId: String(payload.tran_id || '').trim(),
      paymentId: String(payload.paymentID || '').trim(),
      statusQuery: String(payload.status || '').trim(),
      rawPayload: payload,
    });

    return res.redirect(
      302,
      buildFrontendCheckoutRedirect({ bookingId: result.bookingId, outcome: result.outcome })
    );
  } catch (error) {
    console.error('bKash callback error:', error);
    return res.redirect(302, buildFrontendCheckoutRedirect({ bookingId: null, outcome: 'FAILED' }));
  }
});

paymentRouter.get('/callbacks/nagad', async (req: Request, res: Response) => {
  try {
    const payload = (req.query || {}) as Record<string, any>;
    const result = await finalizeNagadCallback({
      tranId: String(payload.tran_id || '').trim(),
      paymentRefId: String(payload.payment_ref_id || '').trim(),
      statusQuery: String(payload.status || '').trim(),
      rawPayload: payload,
    });

    return res.redirect(
      302,
      buildFrontendCheckoutRedirect({ bookingId: result.bookingId, outcome: result.outcome })
    );
  } catch (error) {
    console.error('Nagad callback error:', error);
    return res.redirect(302, buildFrontendCheckoutRedirect({ bookingId: null, outcome: 'FAILED' }));
  }
});
