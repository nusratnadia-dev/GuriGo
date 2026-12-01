import crypto from 'crypto';
import type {
  BookingRecord,
  PaymentGatewayProvider,
  PaymentMethod,
  PaymentStatus,
  PaymentTransactionRecord,
} from '../../../shared/types.ts';
import { db } from '../../db/client.ts';
import { toSqlDateTime } from '../../middleware/auth.ts';
import { calculateTripBudget } from '../budget.service.ts';
import {
  executeOrQueryBkashPayment,
  getBkashConfig,
  initiateBkashPayment,
} from './bkash.gateway.ts';
import {
  getNagadConfig,
  initiateNagadPayment,
  verifyNagadPayment,
} from './nagad.gateway.ts';
import type { GatewayVerifyResult, PaymentMethodAvailability } from './payment.types.ts';
import {
  getSslcommerzConfig,
  initiateSslcommerzPayment,
  validateSslcommerzPayment,
} from './sslcommerz.gateway.ts';

export class PaymentConfigError extends Error {
  missingEnvVars: string[];
  constructor(message: string, missingEnvVars: string[]) {
    super(message);
    this.missingEnvVars = missingEnvVars;
  }
}

export class PaymentConflictError extends Error {}

function getNowSqlExpr(): string {
  return db.driver === 'mysql' ? 'NOW()' : "datetime('now')";
}

function sanitizeGatewayPayload(raw: Record<string, unknown> | undefined): string | null {
  if (!raw) return null;
  const copy: Record<string, unknown> = {};
  const blocked = new Set(['store_passwd', 'app_secret', 'password', 'id_token', 'refresh_token']);
  for (const [k, v] of Object.entries(raw)) {
    if (!blocked.has(k.toLowerCase())) {
      copy[k] = v;
    }
  }
  return JSON.stringify(copy).slice(0, 16000);
}

export function mapTransactionRow(r: any): PaymentTransactionRecord {
  return {
    id: Number(r.id),
    bookingId: Number(r.booking_id),
    tranId: r.tran_id,
    paymentMethod: r.payment_method,
    gatewayProvider: r.gateway_provider,
    amount: Number(r.amount),
    currency: r.currency || 'BDT',
    status: r.status,
    gatewayValId: r.gateway_val_id || null,
    gatewayTranId: r.gateway_tran_id || null,
    cardType: r.card_type || null,
    cardIssuer: r.card_issuer || null,
    bankTranId: r.bank_tran_id || null,
    failureReason: r.failure_reason || null,
    verifiedAt: r.verified_at ? String(r.verified_at) : null,
    expiresAt: r.expires_at ? String(r.expires_at) : null,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

export function mapBookingRow(
  b: any,
  transactions?: PaymentTransactionRecord[]
): BookingRecord {
  return {
    id: Number(b.id),
    bookingRef: b.booking_ref,
    tripId: b.trip_id ? Number(b.trip_id) : null,
    userId: Number(b.user_id),
    userName: b.user_name || undefined,
    userEmail: b.user_email || undefined,
    sourceLocation: b.source_location,
    destinationId: Number(b.destination_id),
    destinationName: b.destination_name,
    departureDate: b.departure_date,
    returnDate: b.return_date,
    tripType: b.trip_type,
    travelers: Number(b.travelers),
    nights: Number(b.nights),
    transportSummary: b.transport_summary,
    hotelSummary: b.hotel_summary,
    roomSummary: b.room_summary,
    numRooms: Number(b.num_rooms),
    transportCost: Number(b.transport_cost),
    hotelCost: Number(b.hotel_cost),
    totalCost: Number(b.total_cost),
    costPerPerson: Number(b.cost_per_person),
    status: b.status || 'PENDING_PAYMENT',
    paymentStatus: b.payment_status || 'PENDING',
    paymentMethod: b.payment_method || null,
    paidAmount: Number(b.paid_amount || 0),
    currency: b.currency || 'BDT',
    confirmedAt: b.confirmed_at ? String(b.confirmed_at) : null,
    cancelledAt: b.cancelled_at ? String(b.cancelled_at) : null,
    latestTransaction: transactions && transactions.length > 0 ? transactions[0] : null,
    transactions,
    createdAt: String(b.created_at),
  };
}

export function getPaymentMethodsStatus(): PaymentMethodAvailability[] {
  const ssl = getSslcommerzConfig();
  const bkash = getBkashConfig();
  const nagad = getNagadConfig();

  const bkashProvider: PaymentGatewayProvider | null = bkash.configured
    ? 'BKASH_DIRECT'
    : ssl.configured
    ? 'SSLCOMMERZ'
    : null;

  const nagadProvider: PaymentGatewayProvider | null = nagad.configured
    ? 'NAGAD_DIRECT'
    : ssl.configured
    ? 'SSLCOMMERZ'
    : null;

  const cardProvider: PaymentGatewayProvider | null = ssl.configured ? 'SSLCOMMERZ' : null;

  return [
    {
      method: 'BKASH',
      label: 'bKash',
      subtitle: 'Pay securely via bKash mobile wallet',
      configured: Boolean(bkashProvider),
      provider: bkashProvider,
      environment: bkash.configured ? bkash.environment : ssl.environment,
      missingEnvVars: bkashProvider
        ? []
        : [...bkash.missingEnvVars, ...ssl.missingEnvVars],
    },
    {
      method: 'NAGAD',
      label: 'Nagad',
      subtitle: 'Pay securely via Nagad digital wallet',
      configured: Boolean(nagadProvider),
      provider: nagadProvider,
      environment: nagad.configured ? nagad.environment : ssl.environment,
      missingEnvVars: nagadProvider
        ? []
        : [...nagad.missingEnvVars, ...ssl.missingEnvVars],
    },
    {
      method: 'CARD',
      label: 'Debit / Credit Card',
      subtitle: 'Visa & Mastercard hosted secure checkout',
      configured: Boolean(cardProvider),
      provider: cardProvider,
      environment: ssl.environment,
      missingEnvVars: cardProvider ? [] : ssl.missingEnvVars,
    },
  ];
}

export async function createPendingBookingFromTrip(params: {
  userId: number;
  tripId: number;
}): Promise<BookingRecord> {
  const trip = await db.queryOne<any>(
    `SELECT t.*,
      d.name as destination_name,
      tr.route_name, tr.category as transport_category, tr.estimated_price as current_transport_price,
      tc.name as company_name,
      h.name as hotel_name,
      rt.name as room_type_name, rt.beds_per_room, rt.price_per_night as current_room_price
     FROM trips t
     INNER JOIN destinations d ON d.id = t.destination_id
     LEFT JOIN transport_options tr ON tr.id = t.transport_option_id
     LEFT JOIN transport_companies tc ON tc.id = tr.company_id
     LEFT JOIN hotels h ON h.id = t.hotel_id
     LEFT JOIN room_types rt ON rt.id = t.room_type_id
     WHERE t.id = ? AND t.user_id = ?`,
    [params.tripId, params.userId]
  );

  if (!trip) {
    throw new Error('Trip not found or access denied.');
  }
  if (!trip.transport_option_id) {
    throw new Error('Please select a transport option before proceeding to booking.');
  }
  if (!trip.room_type_id) {
    throw new Error('Please select a hotel and room type before proceeding to booking.');
  }

  // Server-authoritative BDT recalculation from live trusted DB catalog prices
  const ticketPrice = Number(trip.current_transport_price || 0);
  const roomPrice = Number(trip.current_room_price || 0);
  const budget = calculateTripBudget({
    ticketPrice,
    tripType: trip.trip_type,
    travelers: Number(trip.travelers),
    roomPricePerNight: roomPrice,
    numRooms: Number(trip.num_rooms),
    nights: Number(trip.nights),
  });

  if (budget.totalBudget <= 0) {
    throw new Error('Booking total must be greater than 0 BDT.');
  }

  const transportSummary = `${trip.company_name} — ${trip.route_name} (${trip.transport_category})`;
  const hotelSummary = trip.hotel_name || 'Hotel';
  const roomSummary = `${trip.room_type_name} (${trip.beds_per_room} bed${Number(trip.beds_per_room) > 1 ? 's' : ''}/room)`;

  const existingPending = await db.queryOne<any>(
    `SELECT * FROM demo_bookings
     WHERE trip_id = ? AND user_id = ? AND status IN ('PENDING_PAYMENT', 'FAILED') AND payment_status != 'PAID'
     ORDER BY id DESC LIMIT 1`,
    [trip.id, params.userId]
  );

  const bookingId = await db.transaction(async (tx) => {
    await tx.execute(
      `UPDATE trips
       SET transport_cost = ?, hotel_cost = ?, total_budget = ?, cost_per_person = ?
       WHERE id = ? AND user_id = ?`,
      [
        budget.transportCost,
        budget.hotelCost,
        budget.totalBudget,
        budget.costPerPerson,
        trip.id,
        params.userId,
      ]
    );

    if (existingPending) {
      await tx.execute(
        `UPDATE demo_bookings
         SET source_location = ?, destination_id = ?, destination_name = ?,
             departure_date = ?, return_date = ?, trip_type = ?, travelers = ?, nights = ?,
             transport_summary = ?, hotel_summary = ?, room_summary = ?, num_rooms = ?,
             transport_cost = ?, hotel_cost = ?, total_cost = ?, cost_per_person = ?,
             status = 'PENDING_PAYMENT', payment_status = 'PENDING'
         WHERE id = ? AND user_id = ?`,
        [
          trip.source_location,
          trip.destination_id,
          trip.destination_name,
          trip.departure_date,
          trip.return_date,
          trip.trip_type,
          Number(trip.travelers),
          Number(trip.nights),
          transportSummary,
          hotelSummary,
          roomSummary,
          Number(trip.num_rooms),
          budget.transportCost,
          budget.hotelCost,
          budget.totalBudget,
          budget.costPerPerson,
          existingPending.id,
          params.userId,
        ]
      );
      return Number(existingPending.id);
    }

    const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
    const bookingRef = `GG-${dateStamp}-${suffix}`;

    const insertRes = await tx.execute(
      `INSERT INTO demo_bookings (
        booking_ref, trip_id, user_id, source_location, destination_id, destination_name,
        departure_date, return_date, trip_type, travelers, nights,
        transport_summary, hotel_summary, room_summary, num_rooms,
        transport_cost, hotel_cost, total_cost, cost_per_person,
        status, payment_status, paid_amount, currency
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING_PAYMENT', 'PENDING', 0, 'BDT')`,
      [
        bookingRef,
        trip.id,
        params.userId,
        trip.source_location,
        trip.destination_id,
        trip.destination_name,
        trip.departure_date,
        trip.return_date,
        trip.trip_type,
        Number(trip.travelers),
        Number(trip.nights),
        transportSummary,
        hotelSummary,
        roomSummary,
        Number(trip.num_rooms),
        budget.transportCost,
        budget.hotelCost,
        budget.totalBudget,
        budget.costPerPerson,
      ]
    );
    return insertRes.insertId;
  });

  const booking = await getOwnedBookingWithTransactions(bookingId, params.userId);
  if (!booking) {
    throw new Error('Unable to load created booking.');
  }
  return booking;
}

export async function getOwnedBookingWithTransactions(
  bookingId: number,
  userId: number
): Promise<BookingRecord | null> {
  const row = await db.queryOne<any>(
    'SELECT * FROM demo_bookings WHERE id = ? AND user_id = ?',
    [bookingId, userId]
  );
  if (!row) return null;

  const txRows = await db.query<any>(
    'SELECT * FROM payment_transactions WHERE booking_id = ? AND user_id = ? ORDER BY id DESC',
    [bookingId, userId]
  );

  return mapBookingRow(row, txRows.map(mapTransactionRow));
}

function buildCallbackUrl(envOverride: string | undefined, baseUrl: string, fallbackPath: string): string {
  const raw = envOverride?.trim();
  if (raw) return raw;
  return `${baseUrl.replace(/\/$/, '')}${fallbackPath}`;
}

export async function initiateBookingPayment(params: {
  userId: number;
  userName: string;
  userEmail: string;
  userPhone: string | null;
  userCity: string | null;
  bookingId: number;
  paymentMethod: PaymentMethod;
  baseUrl: string;
}): Promise<{
  tranId: string;
  redirectUrl: string;
  gatewayProvider: PaymentGatewayProvider;
}> {
  const booking = await db.queryOne<any>(
    'SELECT * FROM demo_bookings WHERE id = ? AND user_id = ?',
    [params.bookingId, params.userId]
  );
  if (!booking) {
    throw new Error('Booking not found or access denied.');
  }
  if (booking.status === 'CONFIRMED' || booking.payment_status === 'PAID') {
    throw new PaymentConflictError('This booking has already been paid and confirmed.');
  }
  if (booking.status === 'CANCELLED') {
    throw new Error('Cancelled bookings cannot be paid. Please create a new booking from your trip plan.');
  }

  const amount = Number(booking.total_cost);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Booking payable amount is invalid.');
  }

  const methods = getPaymentMethodsStatus();
  const selectedMethod = methods.find((m) => m.method === params.paymentMethod);
  if (!selectedMethod || !selectedMethod.configured || !selectedMethod.provider) {
    const missing = selectedMethod?.missingEnvVars || [];
    throw new PaymentConfigError(
      `${params.paymentMethod} payment gateway credentials are not configured on the server yet. Missing: ${missing.join(', ')}.`,
      missing
    );
  }

  const tranId = `GGTXN${Date.now()}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const provider = selectedMethod.provider;
  const nowSql = getNowSqlExpr();

  // Supersede older incomplete transactions for this booking and create a fresh PENDING row
  await db.transaction(async (tx) => {
    await tx.execute(
      `UPDATE payment_transactions
       SET status = 'EXPIRED', failure_reason = 'Superseded by new checkout attempt', updated_at = ${nowSql}
       WHERE booking_id = ? AND status IN ('PENDING', 'PROCESSING')`,
      [booking.id]
    );

    await tx.execute(
      `INSERT INTO payment_transactions (
        booking_id, user_id, tran_id, payment_method, gateway_provider,
        amount, currency, status, expires_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'BDT', 'PENDING', ?)`,
      [
        booking.id,
        params.userId,
        tranId,
        params.paymentMethod,
        provider,
        amount,
        toSqlDateTime(new Date(Date.now() + 30 * 60 * 1000)),
      ]
    );
  });

  const initInput = {
    tranId,
    amount,
    currency: 'BDT' as const,
    paymentMethod: params.paymentMethod,
    productName: `GhuriGo Trip: ${booking.source_location} to ${booking.destination_name} (${booking.booking_ref})`,
    customerName: params.userName,
    customerEmail: params.userEmail,
    customerPhone: params.userPhone || '01700000000',
    customerCity: params.userCity || 'Dhaka',
    successUrl: buildCallbackUrl(
      process.env.PAYMENT_SUCCESS_URL,
      params.baseUrl,
      `/api/payments/callbacks/sslcommerz/success?tran_id=${encodeURIComponent(tranId)}`
    ),
    failUrl: buildCallbackUrl(
      process.env.PAYMENT_FAIL_URL,
      params.baseUrl,
      `/api/payments/callbacks/sslcommerz/fail?tran_id=${encodeURIComponent(tranId)}`
    ),
    cancelUrl: buildCallbackUrl(
      process.env.PAYMENT_CANCEL_URL,
      params.baseUrl,
      `/api/payments/callbacks/sslcommerz/cancel?tran_id=${encodeURIComponent(tranId)}`
    ),
    ipnUrl: buildCallbackUrl(
      process.env.PAYMENT_IPN_URL,
      params.baseUrl,
      '/api/payments/callbacks/sslcommerz/ipn'
    ),
    bkashCallbackUrl: `${params.baseUrl.replace(/\/$/, '')}/api/payments/callbacks/bkash?tran_id=${encodeURIComponent(tranId)}`,
    nagadCallbackUrl: `${params.baseUrl.replace(/\/$/, '')}/api/payments/callbacks/nagad?tran_id=${encodeURIComponent(tranId)}`,
  };

  try {
    const gatewayRes =
      provider === 'BKASH_DIRECT'
        ? await initiateBkashPayment(initInput)
        : provider === 'NAGAD_DIRECT'
        ? await initiateNagadPayment(initInput)
        : await initiateSslcommerzPayment(initInput);

    await db.transaction(async (tx) => {
      await tx.execute(
        `UPDATE payment_transactions
         SET status = 'PROCESSING', gateway_session_key = ?, gateway_tran_id = ?, expires_at = ?, updated_at = ${nowSql}
         WHERE tran_id = ? AND status = 'PENDING'`,
        [
          gatewayRes.gatewaySessionKey || null,
          gatewayRes.gatewayTranId || null,
          toSqlDateTime(new Date(gatewayRes.expiresAtIso)),
          tranId,
        ]
      );
      await tx.execute(
        `UPDATE demo_bookings
         SET payment_status = 'PROCESSING', payment_method = ?
         WHERE id = ? AND status != 'CONFIRMED'`,
        [params.paymentMethod, booking.id]
      );
    });

    return {
      tranId,
      redirectUrl: gatewayRes.redirectUrl,
      gatewayProvider: gatewayRes.gatewayProvider,
    };
  } catch (err: any) {
    const reason = String(err?.message || 'Gateway initiation failed').slice(0, 480);
    await db.execute(
      `UPDATE payment_transactions
       SET status = 'FAILED', failure_reason = ?, updated_at = ${nowSql}
       WHERE tran_id = ?`,
      [reason, tranId]
    );
    throw err;
  }
}

async function applyGatewayVerificationResult(params: {
  txRow: any;
  verifyRes: GatewayVerifyResult;
  normalizedExpectedTranId?: string;
}): Promise<{ outcome: PaymentStatus; bookingId: number }> {
  const { txRow, verifyRes } = params;
  const bookingId = Number(txRow.booking_id);
  const nowSql = getNowSqlExpr();

  const expectedTranId = params.normalizedExpectedTranId || txRow.tran_id;
  const returnedTranId = params.normalizedExpectedTranId
    ? verifyRes.tranId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 20)
    : verifyRes.tranId;

  const expectedAmount = Number(txRow.amount);
  const amountMatches = Math.abs(verifyRes.amount - expectedAmount) <= 0.01;
  const currencyMatches = verifyRes.currency === (txRow.currency || 'BDT');
  const tranMatches = returnedTranId === expectedTranId;

  const fullyVerified = verifyRes.verified && amountMatches && currencyMatches && tranMatches;

  if (!fullyVerified) {
    const reasonParts: string[] = [];
    if (!verifyRes.verified) reasonParts.push(verifyRes.failureReason || 'Gateway verification failed');
    if (!tranMatches) reasonParts.push('Transaction reference mismatch');
    if (!currencyMatches) reasonParts.push(`Currency mismatch (${verifyRes.currency})`);
    if (!amountMatches) reasonParts.push(`Amount mismatch (expected ${expectedAmount}, got ${verifyRes.amount})`);
    const failureReason = reasonParts.join('; ').slice(0, 480);

    await db.transaction(async (tx) => {
      const upd = await tx.execute(
        `UPDATE payment_transactions
         SET status = 'FAILED', gateway_val_id = COALESCE(?, gateway_val_id),
             gateway_tran_id = COALESCE(?, gateway_tran_id),
             failure_reason = ?, raw_callback_json = ?, updated_at = ${nowSql}
         WHERE id = ? AND status IN ('PENDING', 'PROCESSING')`,
        [
          verifyRes.gatewayValId || null,
          verifyRes.gatewayTranId || null,
          failureReason,
          sanitizeGatewayPayload(verifyRes.rawPayload),
          txRow.id,
        ]
      );
      if (upd.affectedRows > 0) {
        await tx.execute(
          `UPDATE demo_bookings
           SET status = 'FAILED', payment_status = 'FAILED'
           WHERE id = ? AND status != 'CONFIRMED'`,
          [bookingId]
        );
      }
    });
    return { outcome: 'FAILED', bookingId };
  }

  await db.transaction(async (tx) => {
    const upd = await tx.execute(
      `UPDATE payment_transactions
       SET status = 'PAID',
           gateway_val_id = COALESCE(?, gateway_val_id),
           gateway_tran_id = COALESCE(?, gateway_tran_id),
           card_type = COALESCE(?, card_type),
           card_issuer = COALESCE(?, card_issuer),
           bank_tran_id = COALESCE(?, bank_tran_id),
           failure_reason = NULL,
           raw_callback_json = ?,
           verified_at = ${nowSql},
           updated_at = ${nowSql}
       WHERE id = ? AND status IN ('PENDING', 'PROCESSING')`,
      [
        verifyRes.gatewayValId || null,
        verifyRes.gatewayTranId || null,
        verifyRes.cardType || null,
        verifyRes.cardIssuer || null,
        verifyRes.bankTranId || null,
        sanitizeGatewayPayload(verifyRes.rawPayload),
        txRow.id,
      ]
    );

    if (upd.affectedRows > 0) {
      await tx.execute(
        `UPDATE demo_bookings
         SET status = 'CONFIRMED',
             payment_status = 'PAID',
             payment_method = ?,
             paid_amount = ?,
             confirmed_at = ${nowSql}
         WHERE id = ?`,
        [txRow.payment_method, verifyRes.amount, bookingId]
      );

      const bookingRow = await tx.queryOne<{ trip_id: number | null }>(
        'SELECT trip_id FROM demo_bookings WHERE id = ?',
        [bookingId]
      );
      if (bookingRow?.trip_id) {
        await tx.execute("UPDATE trips SET status = 'BOOKED' WHERE id = ?", [bookingRow.trip_id]);
      }
    }
  });

  return { outcome: 'PAID', bookingId };
}

export async function finalizeSslcommerzCallback(params: {
  mode: 'success' | 'fail' | 'cancel' | 'ipn';
  tranId: string;
  valId?: string;
  rawPayload: Record<string, unknown>;
}): Promise<{ outcome: PaymentStatus; bookingId: number | null }> {
  if (!params.tranId) {
    return { outcome: 'FAILED', bookingId: null };
  }
  const txRow = await db.queryOne<any>('SELECT * FROM payment_transactions WHERE tran_id = ?', [
    params.tranId,
  ]);
  if (!txRow) {
    return { outcome: 'FAILED', bookingId: null };
  }
  const bookingId = Number(txRow.booking_id);

  // Idempotent protection against replay / duplicate IPN + redirect callbacks
  if (txRow.status === 'PAID') {
    return { outcome: 'PAID', bookingId };
  }

  const nowSql = getNowSqlExpr();

  if (params.mode === 'fail' || params.mode === 'cancel') {
    const nextTxStatus: PaymentStatus = params.mode === 'cancel' ? 'CANCELLED' : 'FAILED';
    const nextBookingStatus = params.mode === 'cancel' ? 'PENDING_PAYMENT' : 'FAILED';
    const reason =
      params.mode === 'cancel'
        ? 'Payment cancelled by user at gateway.'
        : String(params.rawPayload.error || params.rawPayload.failedreason || 'Payment failed at gateway.');

    await db.transaction(async (tx) => {
      const upd = await tx.execute(
        `UPDATE payment_transactions
         SET status = ?, failure_reason = ?, raw_callback_json = ?, updated_at = ${nowSql}
         WHERE id = ? AND status IN ('PENDING', 'PROCESSING')`,
        [nextTxStatus, reason.slice(0, 480), sanitizeGatewayPayload(params.rawPayload), txRow.id]
      );
      if (upd.affectedRows > 0) {
        await tx.execute(
          `UPDATE demo_bookings
           SET status = ?, payment_status = ?
           WHERE id = ? AND status != 'CONFIRMED'`,
          [nextBookingStatus, nextTxStatus, bookingId]
        );
      }
    });
    return { outcome: nextTxStatus, bookingId };
  }

  // Success or IPN MUST perform server-to-server SSLCOMMERZ validation with val_id
  if (!params.valId) {
    await db.execute(
      `UPDATE payment_transactions
       SET status = 'FAILED', failure_reason = 'Missing val_id in gateway callback', updated_at = ${nowSql}
       WHERE id = ? AND status IN ('PENDING', 'PROCESSING')`,
      [txRow.id]
    );
    return { outcome: 'FAILED', bookingId };
  }

  const verifyRes = await validateSslcommerzPayment({
    valId: params.valId,
    expectedTranId: txRow.tran_id,
  });

  return applyGatewayVerificationResult({ txRow, verifyRes });
}

export async function finalizeBkashCallback(params: {
  tranId: string;
  paymentId: string;
  statusQuery: string;
  rawPayload: Record<string, unknown>;
}): Promise<{ outcome: PaymentStatus; bookingId: number | null }> {
  const txRow = params.tranId
    ? await db.queryOne<any>('SELECT * FROM payment_transactions WHERE tran_id = ?', [params.tranId])
    : await db.queryOne<any>('SELECT * FROM payment_transactions WHERE gateway_tran_id = ?', [
        params.paymentId,
      ]);

  if (!txRow) return { outcome: 'FAILED', bookingId: null };
  const bookingId = Number(txRow.booking_id);
  if (txRow.status === 'PAID') return { outcome: 'PAID', bookingId };

  const nowSql = getNowSqlExpr();
  const normalized = params.statusQuery.toLowerCase();
  if (normalized === 'cancel' || normalized === 'failure') {
    const nextStatus: PaymentStatus = normalized === 'cancel' ? 'CANCELLED' : 'FAILED';
    await db.transaction(async (tx) => {
      const upd = await tx.execute(
        `UPDATE payment_transactions
         SET status = ?, failure_reason = ?, raw_callback_json = ?, updated_at = ${nowSql}
         WHERE id = ? AND status IN ('PENDING', 'PROCESSING')`,
        [
          nextStatus,
          `bKash callback status: ${normalized}`,
          sanitizeGatewayPayload(params.rawPayload),
          txRow.id,
        ]
      );
      if (upd.affectedRows > 0) {
        await tx.execute(
          `UPDATE demo_bookings SET status = ?, payment_status = ? WHERE id = ? AND status != 'CONFIRMED'`,
          [nextStatus === 'CANCELLED' ? 'PENDING_PAYMENT' : 'FAILED', nextStatus, bookingId]
        );
      }
    });
    return { outcome: nextStatus, bookingId };
  }

  const paymentId = params.paymentId || txRow.gateway_tran_id;
  if (!paymentId) {
    return { outcome: 'FAILED', bookingId };
  }

  const verifyRes = await executeOrQueryBkashPayment({
    paymentId,
    expectedTranId: txRow.tran_id,
  });

  return applyGatewayVerificationResult({ txRow, verifyRes });
}

export async function finalizeNagadCallback(params: {
  tranId: string;
  paymentRefId: string;
  statusQuery: string;
  rawPayload: Record<string, unknown>;
}): Promise<{ outcome: PaymentStatus; bookingId: number | null }> {
  const txRow = params.tranId
    ? await db.queryOne<any>('SELECT * FROM payment_transactions WHERE tran_id = ?', [params.tranId])
    : await db.queryOne<any>('SELECT * FROM payment_transactions WHERE gateway_tran_id = ?', [
        params.paymentRefId,
      ]);

  if (!txRow) return { outcome: 'FAILED', bookingId: null };
  const bookingId = Number(txRow.booking_id);
  if (txRow.status === 'PAID') return { outcome: 'PAID', bookingId };

  const nowSql = getNowSqlExpr();
  const lowerStatus = params.statusQuery.toLowerCase();
  if (lowerStatus === 'aborted' || lowerStatus === 'cancelled' || lowerStatus === 'failed') {
    const nextStatus: PaymentStatus = lowerStatus === 'failed' ? 'FAILED' : 'CANCELLED';
    await db.transaction(async (tx) => {
      const upd = await tx.execute(
        `UPDATE payment_transactions
         SET status = ?, failure_reason = ?, raw_callback_json = ?, updated_at = ${nowSql}
         WHERE id = ? AND status IN ('PENDING', 'PROCESSING')`,
        [
          nextStatus,
          `Nagad callback status: ${lowerStatus}`,
          sanitizeGatewayPayload(params.rawPayload),
          txRow.id,
        ]
      );
      if (upd.affectedRows > 0) {
        await tx.execute(
          `UPDATE demo_bookings SET status = ?, payment_status = ? WHERE id = ? AND status != 'CONFIRMED'`,
          [nextStatus === 'CANCELLED' ? 'PENDING_PAYMENT' : 'FAILED', nextStatus, bookingId]
        );
      }
    });
    return { outcome: nextStatus, bookingId };
  }

  const paymentRefId = params.paymentRefId || txRow.gateway_tran_id;
  if (!paymentRefId) return { outcome: 'FAILED', bookingId };

  const verifyRes = await verifyNagadPayment({
    paymentRefId,
    expectedTranId: txRow.tran_id,
  });

  return applyGatewayVerificationResult({
    txRow,
    verifyRes,
    normalizedExpectedTranId: txRow.tran_id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 20),
  });
}
