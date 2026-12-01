import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/client.ts';
import { requireAuth, requireVerified, type AuthRequest } from '../middleware/auth.ts';
import { calculateTripBudget, computeNights } from '../services/budget.service.ts';
import {
  createPendingBookingFromTrip,
  getOwnedBookingWithTransactions,
  mapBookingRow,
  mapTransactionRow,
} from '../services/payments/payment.service.ts';

export const userRouter = Router();

userRouter.use(requireAuth, requireVerified);

const tripInputSchema = z.object({
  sourceLocation: z.string().trim().min(2, 'Starting location is required.').max(120),
  destinationId: z.coerce.number().int().positive('Please select a valid destination.'),
  departureDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid departure date format (YYYY-MM-DD).'),
  returnDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .nullable()
    .or(z.literal('')),
  tripType: z.enum(['ONE_WAY', 'ROUND_TRIP']),
  travelers: z.coerce.number().int().min(1, 'At least 1 traveler is required.').max(100),
  nights: z.coerce.number().int().min(0).max(60).optional(),
  transportOptionId: z.coerce.number().int().positive().optional().nullable(),
  hotelId: z.coerce.number().int().positive().optional().nullable(),
  roomTypeId: z.coerce.number().int().positive().optional().nullable(),
  numRooms: z.coerce.number().int().min(0).max(50).default(1),
  status: z.enum(['DRAFT', 'SAVED']).optional(),
  notes: z.string().trim().max(1000).optional().nullable(),
});

function validateFutureDate(dateStr: string): void {
  const today = new Date();
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(
    today.getDate()
  ).padStart(2, '0')}`;
  if (dateStr < todayIso) {
    throw new Error('Departure date cannot be in the past.');
  }
}

async function resolveAuthoritativeTripData(input: z.infer<typeof tripInputSchema>, checkFuture = true) {
  if (checkFuture) {
    validateFutureDate(input.departureDate);
  }

  const dest = await db.queryOne<{ id: number; name: string; slug: string }>(
    "SELECT id, name, slug FROM destinations WHERE id = ? AND status = 'PUBLISHED'",
    [input.destinationId]
  );
  if (!dest) {
    throw new Error('Selected destination is not available.');
  }

  if (input.sourceLocation.trim().toLowerCase() === dest.name.trim().toLowerCase()) {
    throw new Error('Starting location and destination cannot be the same.');
  }

  const normalizedReturn = input.tripType === 'ROUND_TRIP' && input.returnDate ? input.returnDate : null;
  if (input.tripType === 'ROUND_TRIP' && !normalizedReturn) {
    throw new Error('Return date is required for a round trip.');
  }

  const nights = computeNights(input.departureDate, normalizedReturn, input.tripType, input.nights ?? 1);

  let ticketPrice = 0;
  let transportRow: any = null;
  if (input.transportOptionId) {
    transportRow = await db.queryOne<any>(
      `SELECT t.*, c.name as company_name
       FROM transport_options t
       INNER JOIN transport_companies c ON c.id = t.company_id
       WHERE t.id = ? AND t.destination_id = ? AND t.is_active = 1`,
      [input.transportOptionId, dest.id]
    );
    if (!transportRow) {
      throw new Error('Selected sample transport option is invalid for this destination.');
    }
    ticketPrice = Number(transportRow.estimated_price);
  }

  let roomPricePerNight = 0;
  let hotelRow: any = null;
  let roomRow: any = null;
  let resolvedHotelId = input.hotelId ?? null;
  let resolvedRoomTypeId = input.roomTypeId ?? null;
  const numRooms = resolvedRoomTypeId ? Math.max(1, input.numRooms) : 0;

  if (resolvedRoomTypeId) {
    roomRow = await db.queryOne<any>(
      `SELECT r.*, h.id as h_id, h.name as hotel_name, h.destination_id as h_dest_id
       FROM room_types r
       INNER JOIN hotels h ON h.id = r.hotel_id
       WHERE r.id = ? AND r.is_active = 1 AND h.is_active = 1`,
      [resolvedRoomTypeId]
    );
    if (!roomRow || Number(roomRow.h_dest_id) !== Number(dest.id)) {
      throw new Error('Selected hotel room type does not belong to this destination.');
    }
    resolvedHotelId = Number(roomRow.h_id);
    hotelRow = { id: Number(roomRow.h_id), name: roomRow.hotel_name };
    roomPricePerNight = Number(roomRow.price_per_night);
  } else if (resolvedHotelId) {
    hotelRow = await db.queryOne<any>(
      'SELECT id, name FROM hotels WHERE id = ? AND destination_id = ? AND is_active = 1',
      [resolvedHotelId, dest.id]
    );
    if (!hotelRow) {
      throw new Error('Selected hotel is not valid for this destination.');
    }
  }

  const budget = calculateTripBudget({
    ticketPrice,
    tripType: input.tripType,
    travelers: input.travelers,
    roomPricePerNight,
    numRooms,
    nights,
  });

  return {
    dest,
    normalizedReturn,
    nights,
    transportRow,
    hotelRow,
    roomRow,
    resolvedHotelId,
    resolvedRoomTypeId,
    numRooms,
    budget,
  };
}

function mapTripRow(r: any) {
  const storedTotal = Number(r.total_budget || 0);
  let priceChanged = false;
  let recalculatedTotal = storedTotal;

  if (r.current_transport_price != null || r.current_room_price != null) {
    try {
      const live = calculateTripBudget({
        ticketPrice: r.current_transport_price != null ? Number(r.current_transport_price) : 0,
        tripType: r.trip_type,
        travelers: Number(r.travelers),
        roomPricePerNight: r.current_room_price != null ? Number(r.current_room_price) : 0,
        numRooms: r.room_type_id ? Number(r.num_rooms) : 0,
        nights: Number(r.nights),
      });
      recalculatedTotal = live.totalBudget;
      priceChanged = Math.abs(recalculatedTotal - storedTotal) > 0.01;
    } catch {
      // ignore if archived data
    }
  }

  return {
    id: Number(r.id),
    userId: Number(r.user_id),
    sourceLocation: r.source_location,
    destinationId: Number(r.destination_id),
    destinationName: r.destination_name,
    destinationSlug: r.destination_slug,
    destinationImage: r.destination_image,
    departureDate: r.departure_date,
    returnDate: r.return_date,
    tripType: r.trip_type,
    travelers: Number(r.travelers),
    nights: Number(r.nights),
    transportOptionId: r.transport_option_id ? Number(r.transport_option_id) : null,
    transportSummary: r.company_name ? `${r.company_name} — ${r.route_name}` : null,
    transportCategory: r.transport_category || null,
    currentTransportPrice: r.current_transport_price != null ? Number(r.current_transport_price) : null,
    hotelId: r.hotel_id ? Number(r.hotel_id) : null,
    hotelName: r.hotel_name || null,
    roomTypeId: r.room_type_id ? Number(r.room_type_id) : null,
    roomTypeName: r.room_type_name || null,
    bedsPerRoom: r.beds_per_room != null ? Number(r.beds_per_room) : null,
    currentRoomPrice: r.current_room_price != null ? Number(r.current_room_price) : null,
    numRooms: Number(r.num_rooms),
    transportCost: Number(r.transport_cost),
    hotelCost: Number(r.hotel_cost),
    totalBudget: storedTotal,
    costPerPerson: Number(r.cost_per_person),
    priceChanged,
    recalculatedTotal,
    status: r.status,
    notes: r.notes || null,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

const TRIP_SELECT_SQL = `
  SELECT t.*,
    d.name as destination_name, d.slug as destination_slug, d.image_url as destination_image,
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
`;

// Dashboard Overview (strictly scoped to req.user.id)
userRouter.get('/dashboard', async (req: AuthRequest, res) => {
  try {
    const userId = req.user!.id;
    const todayIso = new Date().toISOString().slice(0, 10);

    const [tripStats, bookingStats, recentTrips, upcomingTrips, recentBookings] = await Promise.all([
      db.queryOne<{ total_trips: number; saved_trips: number }>(
        `SELECT COUNT(*) as total_trips,
                SUM(CASE WHEN status IN ('SAVED','DRAFT') THEN 1 ELSE 0 END) as saved_trips
         FROM trips WHERE user_id = ?`,
        [userId]
      ),
      db.queryOne<{ total_bookings: number }>(
        'SELECT COUNT(*) as total_bookings FROM demo_bookings WHERE user_id = ?',
        [userId]
      ),
      db.query<any>(
        `${TRIP_SELECT_SQL} WHERE t.user_id = ? ORDER BY t.updated_at DESC LIMIT 5`,
        [userId]
      ),
      db.query<any>(
        `${TRIP_SELECT_SQL} WHERE t.user_id = ? AND t.departure_date >= ? ORDER BY t.departure_date ASC LIMIT 4`,
        [userId, todayIso]
      ),
      db.query<any>(
        'SELECT * FROM demo_bookings WHERE user_id = ? ORDER BY created_at DESC LIMIT 5',
        [userId]
      ),
    ]);

    return res.json({
      stats: {
        totalTrips: Number(tripStats?.total_trips || 0),
        savedTrips: Number(tripStats?.saved_trips || 0),
        totalBookings: Number(bookingStats?.total_bookings || 0),
      },
      recentTrips: recentTrips.map(mapTripRow),
      upcomingTrips: upcomingTrips.map(mapTripRow),
      recentBookings: recentBookings.map((b) => mapBookingRow(b)),
    });
  } catch (error) {
    console.error('User dashboard error:', error);
    return res.status(500).json({ error: 'Unable to load dashboard summary.' });
  }
});

// Server-authoritative live budget preview calculation
userRouter.post('/trips/calculate', async (req: AuthRequest, res) => {
  try {
    const parsed = tripInputSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid trip parameters.' });
    }
    const resolved = await resolveAuthoritativeTripData(parsed.data, false);
    return res.json({
      destinationName: resolved.dest.name,
      nights: resolved.nights,
      transportSummary: resolved.transportRow
        ? `${resolved.transportRow.company_name} — ${resolved.transportRow.route_name}`
        : null,
      hotelName: resolved.hotelRow?.name || null,
      roomSummary: resolved.roomRow
        ? `${resolved.roomRow.name} (${resolved.roomRow.beds_per_room} bed${resolved.roomRow.beds_per_room > 1 ? 's' : ''}/room)`
        : null,
      budget: resolved.budget,
    });
  } catch (error: any) {
    return res.status(400).json({ error: error?.message || 'Unable to calculate budget.' });
  }
});

// List user's own trips
userRouter.get('/trips', async (req: AuthRequest, res) => {
  try {
    const rows = await db.query<any>(
      `${TRIP_SELECT_SQL} WHERE t.user_id = ? ORDER BY t.updated_at DESC`,
      [req.user!.id]
    );
    return res.json({ items: rows.map(mapTripRow) });
  } catch (error) {
    console.error('List trips error:', error);
    return res.status(500).json({ error: 'Unable to load your saved trips.' });
  }
});

// Get single trip (strict ownership)
userRouter.get('/trips/:id', async (req: AuthRequest, res) => {
  try {
    const tripId = Number(req.params.id);
    if (!Number.isInteger(tripId) || tripId <= 0) {
      return res.status(400).json({ error: 'Invalid trip ID.' });
    }
    const row = await db.queryOne<any>(
      `${TRIP_SELECT_SQL} WHERE t.id = ? AND t.user_id = ?`,
      [tripId, req.user!.id]
    );
    if (!row) {
      return res.status(404).json({ error: 'Trip not found or access denied.' });
    }
    return res.json({ trip: mapTripRow(row) });
  } catch (error) {
    console.error('Get trip error:', error);
    return res.status(500).json({ error: 'Unable to load trip details.' });
  }
});

// Create & Save Trip (server computes authoritative BDT budget)
userRouter.post('/trips', async (req: AuthRequest, res) => {
  try {
    const parsed = tripInputSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid trip input.' });
    }
    const resolved = await resolveAuthoritativeTripData(parsed.data, true);
    const status = parsed.data.status || 'SAVED';

    const insertRes = await db.execute(
      `INSERT INTO trips (
        user_id, source_location, destination_id, departure_date, return_date,
        trip_type, travelers, nights, transport_option_id, hotel_id, room_type_id,
        num_rooms, transport_cost, hotel_cost, total_budget, cost_per_person, status, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.user!.id,
        parsed.data.sourceLocation,
        resolved.dest.id,
        parsed.data.departureDate,
        resolved.normalizedReturn,
        parsed.data.tripType,
        parsed.data.travelers,
        resolved.nights,
        parsed.data.transportOptionId || null,
        resolved.resolvedHotelId,
        resolved.resolvedRoomTypeId,
        resolved.numRooms,
        resolved.budget.transportCost,
        resolved.budget.hotelCost,
        resolved.budget.totalBudget,
        resolved.budget.costPerPerson,
        status,
        parsed.data.notes || null,
      ]
    );

    const created = await db.queryOne<any>(`${TRIP_SELECT_SQL} WHERE t.id = ?`, [insertRes.insertId]);
    return res.status(201).json({
      trip: mapTripRow(created!),
      message: 'Travel plan saved with server-verified BDT estimate.',
    });
  } catch (error: any) {
    return res.status(400).json({ error: error?.message || 'Unable to save travel plan.' });
  }
});

// Update existing Trip (strict ownership + server budget recalculation)
userRouter.put('/trips/:id', async (req: AuthRequest, res) => {
  try {
    const tripId = Number(req.params.id);
    if (!Number.isInteger(tripId) || tripId <= 0) {
      return res.status(400).json({ error: 'Invalid trip ID.' });
    }
    const existing = await db.queryOne<{ id: number }>(
      'SELECT id FROM trips WHERE id = ? AND user_id = ?',
      [tripId, req.user!.id]
    );
    if (!existing) {
      return res.status(404).json({ error: 'Trip not found or access denied.' });
    }

    const parsed = tripInputSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid trip details.' });
    }
    const resolved = await resolveAuthoritativeTripData(parsed.data, true);

    await db.execute(
      `UPDATE trips SET
        source_location = ?, destination_id = ?, departure_date = ?, return_date = ?,
        trip_type = ?, travelers = ?, nights = ?, transport_option_id = ?,
        hotel_id = ?, room_type_id = ?, num_rooms = ?,
        transport_cost = ?, hotel_cost = ?, total_budget = ?, cost_per_person = ?,
        status = ?, notes = ?, updated_at = ${db.driver === 'mysql' ? 'NOW()' : "datetime('now')"}
       WHERE id = ? AND user_id = ?`,
      [
        parsed.data.sourceLocation,
        resolved.dest.id,
        parsed.data.departureDate,
        resolved.normalizedReturn,
        parsed.data.tripType,
        parsed.data.travelers,
        resolved.nights,
        parsed.data.transportOptionId || null,
        resolved.resolvedHotelId,
        resolved.resolvedRoomTypeId,
        resolved.numRooms,
        resolved.budget.transportCost,
        resolved.budget.hotelCost,
        resolved.budget.totalBudget,
        resolved.budget.costPerPerson,
        parsed.data.status || 'SAVED',
        parsed.data.notes || null,
        tripId,
        req.user!.id,
      ]
    );

    const updated = await db.queryOne<any>(`${TRIP_SELECT_SQL} WHERE t.id = ?`, [tripId]);
    return res.json({
      trip: mapTripRow(updated!),
      message: 'Travel plan updated with recalculated BDT budget.',
    });
  } catch (error: any) {
    return res.status(400).json({ error: error?.message || 'Unable to update travel plan.' });
  }
});

// Delete Trip (strict ownership)
userRouter.delete('/trips/:id', async (req: AuthRequest, res) => {
  try {
    const tripId = Number(req.params.id);
    if (!Number.isInteger(tripId) || tripId <= 0) {
      return res.status(400).json({ error: 'Invalid trip ID.' });
    }
    const result = await db.execute('DELETE FROM trips WHERE id = ? AND user_id = ?', [
      tripId,
      req.user!.id,
    ]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Trip not found or access denied.' });
    }
    return res.json({ deleted: true, message: 'Travel plan deleted.' });
  } catch (error) {
    console.error('Delete trip error:', error);
    return res.status(500).json({ error: 'Unable to delete trip.' });
  }
});

// List user's own Bookings (with latest payment transaction summary)
userRouter.get('/bookings', async (req: AuthRequest, res) => {
  try {
    const rows = await db.query<any>(
      'SELECT * FROM demo_bookings WHERE user_id = ? ORDER BY created_at DESC',
      [req.user!.id]
    );
    const txRows = await db.query<any>(
      'SELECT * FROM payment_transactions WHERE user_id = ? ORDER BY id DESC',
      [req.user!.id]
    );
    const txByBooking = new Map<number, ReturnType<typeof mapTransactionRow>[]>();
    for (const tx of txRows) {
      const mapped = mapTransactionRow(tx);
      const list = txByBooking.get(mapped.bookingId) || [];
      list.push(mapped);
      txByBooking.set(mapped.bookingId, list);
    }

    return res.json({
      items: rows.map((b) => mapBookingRow(b, txByBooking.get(Number(b.id)) || [])),
    });
  } catch (error) {
    console.error('List bookings error:', error);
    return res.status(500).json({ error: 'Unable to load bookings.' });
  }
});

// Get single Booking (strict ownership + payment history)
userRouter.get('/bookings/:id', async (req: AuthRequest, res) => {
  try {
    const bookingId = Number(req.params.id);
    if (!Number.isInteger(bookingId) || bookingId <= 0) {
      return res.status(400).json({ error: 'Invalid booking ID.' });
    }
    const booking = await getOwnedBookingWithTransactions(bookingId, req.user!.id);
    if (!booking) {
      return res.status(404).json({ error: 'Booking not found or access denied.' });
    }
    return res.json({ booking });
  } catch (error) {
    console.error('Get booking error:', error);
    return res.status(500).json({ error: 'Unable to load booking details.' });
  }
});

// Create Pending Booking from an existing Trip ID (requires payment verification to confirm)
userRouter.post('/bookings', async (req: AuthRequest, res) => {
  try {
    const tripId = Number(req.body?.tripId);
    if (!Number.isInteger(tripId) || tripId <= 0) {
      return res.status(400).json({ error: 'A valid saved tripId is required to create a booking.' });
    }

    const booking = await createPendingBookingFromTrip({
      userId: req.user!.id,
      tripId,
    });
    return res.status(201).json({
      booking,
      message: 'Booking created. Complete payment to confirm your reservation.',
    });
  } catch (error: any) {
    const msg = error?.message || 'Unable to create booking.';
    return res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
  }
});

userRouter.patch('/bookings/:id/cancel', async (req: AuthRequest, res) => {
  try {
    const bookingId = Number(req.params.id);
    if (!Number.isInteger(bookingId) || bookingId <= 0) {
      return res.status(400).json({ error: 'Invalid booking ID.' });
    }
    const nowSql = db.driver === 'mysql' ? 'NOW()' : "datetime('now')";
    const result = await db.execute(
      `UPDATE demo_bookings
       SET status = 'CANCELLED', cancelled_at = ${nowSql}
       WHERE id = ? AND user_id = ? AND status != 'CANCELLED'`,
      [bookingId, req.user!.id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Booking not found or already cancelled.' });
    }
    await db.execute(
      `UPDATE payment_transactions
       SET status = 'CANCELLED', updated_at = ${nowSql}
       WHERE booking_id = ? AND user_id = ? AND status IN ('PENDING', 'PROCESSING')`,
      [bookingId, req.user!.id]
    );
    return res.json({ message: 'Booking cancelled.' });
  } catch (error) {
    console.error('Cancel booking error:', error);
    return res.status(500).json({ error: 'Unable to cancel booking.' });
  }
});
