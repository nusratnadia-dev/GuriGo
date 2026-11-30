import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { Router } from 'express';
import { z } from 'zod';
import { ALL_ADMIN_PERMISSIONS } from '../../shared/types.ts';
import { db } from '../db/client.ts';
import {
  isSafeUrl,
  recordAuditLog,
  requireAdmin,
  requireAuth,
  requireSuperAdmin,
  toPublicUser,
  type AuthRequest,
  type DbUserRow,
} from '../middleware/auth.ts';
import { invalidatePublicCache } from '../services/cache.service.ts';
import { emailSettingsRouter } from './email.routes.ts';

export const adminRouter = Router();

adminRouter.use(requireAuth);
adminRouter.use('/email-settings', emailSettingsRouter);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max
});

function detectImageType(buffer: Buffer): { mime: string; ext: string } | null {
  if (buffer.length < 12) return null;
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: 'image/jpeg', ext: '.jpg' };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mime: 'image/png', ext: '.png' };
  }
  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mime: 'image/webp', ext: '.webp' };
  }
  return null;
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function parseJsonSafe<T>(val: string | null | undefined, fallback: T): T {
  if (!val) return fallback;
  try {
    return JSON.parse(val) as T;
  } catch {
    return fallback;
  }
}

// ============================================================================
// A. ADMIN DASHBOARD (100% REAL SQL STATISTICS & TRENDS)
// ============================================================================
adminRouter.get('/dashboard', requireAdmin('dashboard.view'), async (_req, res) => {
  try {
    const [
      userCounts,
      tripCounts,
      bookingCount,
      destCount,
      transportCount,
      hotelCount,
      recentUsers,
      recentTrips,
      recentBookings,
      popularDestinations,
      userTrendRaw,
      tripTrendRaw,
      bookingTrendRaw,
    ] = await Promise.all([
      db.queryOne<{ total: number; verified: number; unverified: number }>(
        `SELECT COUNT(*) as total,
                SUM(CASE WHEN email_verified = 1 THEN 1 ELSE 0 END) as verified,
                SUM(CASE WHEN email_verified = 0 THEN 1 ELSE 0 END) as unverified
         FROM users`
      ),
      db.queryOne<{ total: number; saved: number }>(
        `SELECT COUNT(*) as total,
                SUM(CASE WHEN status IN ('SAVED','DRAFT') THEN 1 ELSE 0 END) as saved
         FROM trips`
      ),
      db.queryOne<{ total: number }>('SELECT COUNT(*) as total FROM demo_bookings'),
      db.queryOne<{ total: number }>("SELECT COUNT(*) as total FROM destinations WHERE status != 'ARCHIVED'"),
      db.queryOne<{ total: number }>('SELECT COUNT(*) as total FROM transport_options WHERE is_active = 1'),
      db.queryOne<{ total: number }>('SELECT COUNT(*) as total FROM hotels WHERE is_active = 1'),
      db.query<DbUserRow>('SELECT * FROM users ORDER BY created_at DESC LIMIT 6'),
      db.query<any>(
        `SELECT t.id, t.source_location, t.departure_date, t.travelers, t.total_budget, t.status, t.created_at,
                d.name as destination_name, u.full_name as user_name, u.email as user_email
         FROM trips t
         INNER JOIN destinations d ON d.id = t.destination_id
         INNER JOIN users u ON u.id = t.user_id
         ORDER BY t.created_at DESC LIMIT 6`
      ),
      db.query<any>(
        `SELECT b.*, u.full_name as user_name, u.email as user_email
         FROM demo_bookings b
         INNER JOIN users u ON u.id = b.user_id
         ORDER BY b.created_at DESC LIMIT 6`
      ),
      db.query<any>(
        `SELECT d.id, d.name, d.division,
                COUNT(DISTINCT t.id) as trip_count,
                COUNT(DISTINCT b.id) as booking_count
         FROM destinations d
         LEFT JOIN trips t ON t.destination_id = d.id
         LEFT JOIN demo_bookings b ON b.destination_id = d.id
         WHERE d.status = 'PUBLISHED'
         GROUP BY d.id, d.name, d.division
         ORDER BY trip_count DESC, booking_count DESC, d.name ASC
         LIMIT 6`
      ),
      db.query<{ day: string; c: number }>(
        'SELECT SUBSTR(CAST(created_at AS CHAR), 1, 10) as day, COUNT(*) as c FROM users GROUP BY day ORDER BY day DESC LIMIT 14'
      ).catch(() =>
        db.query<{ day: string; c: number }>(
          'SELECT substr(created_at, 1, 10) as day, COUNT(*) as c FROM users GROUP BY day ORDER BY day DESC LIMIT 14'
        )
      ),
      db.query<{ day: string; c: number }>(
        'SELECT SUBSTR(CAST(created_at AS CHAR), 1, 10) as day, COUNT(*) as c FROM trips GROUP BY day ORDER BY day DESC LIMIT 14'
      ).catch(() =>
        db.query<{ day: string; c: number }>(
          'SELECT substr(created_at, 1, 10) as day, COUNT(*) as c FROM trips GROUP BY day ORDER BY day DESC LIMIT 14'
        )
      ),
      db.query<{ day: string; c: number }>(
        'SELECT SUBSTR(CAST(created_at AS CHAR), 1, 10) as day, COUNT(*) as c FROM demo_bookings GROUP BY day ORDER BY day DESC LIMIT 14'
      ).catch(() =>
        db.query<{ day: string; c: number }>(
          'SELECT substr(created_at, 1, 10) as day, COUNT(*) as c FROM demo_bookings GROUP BY day ORDER BY day DESC LIMIT 14'
        )
      ),
    ]);

    // Merge 7-day trend series for Recharts
    const userDayMap = new Map(userTrendRaw.map((r) => [r.day, Number(r.c)]));
    const tripDayMap = new Map(tripTrendRaw.map((r) => [r.day, Number(r.c)]));
    const bookingDayMap = new Map(bookingTrendRaw.map((r) => [r.day, Number(r.c)]));

    const trends: Array<{ date: string; users: number; trips: number; bookings: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
      trends.push({
        date: d.slice(5),
        users: userDayMap.get(d) || 0,
        trips: tripDayMap.get(d) || 0,
        bookings: bookingDayMap.get(d) || 0,
      });
    }

    return res.json({
      stats: {
        totalUsers: Number(userCounts?.total || 0),
        verifiedUsers: Number(userCounts?.verified || 0),
        unverifiedUsers: Number(userCounts?.unverified || 0),
        totalTrips: Number(tripCounts?.total || 0),
        savedTrips: Number(tripCounts?.saved || 0),
        totalBookings: Number(bookingCount?.total || 0),
        totalDestinations: Number(destCount?.total || 0),
        totalTransportOptions: Number(transportCount?.total || 0),
        totalHotels: Number(hotelCount?.total || 0),
      },
      trends,
      popularDestinations: popularDestinations.map((p) => ({
        id: Number(p.id),
        name: p.name,
        division: p.division,
        tripCount: Number(p.trip_count || 0),
        bookingCount: Number(p.booking_count || 0),
      })),
      recentUsers: recentUsers.map(toPublicUser),
      recentTrips: recentTrips.map((t) => ({
        id: Number(t.id),
        sourceLocation: t.source_location,
        destinationName: t.destination_name,
        departureDate: t.departure_date,
        travelers: Number(t.travelers),
        totalBudget: Number(t.total_budget),
        status: t.status,
        userName: t.user_name,
        userEmail: t.user_email,
        createdAt: String(t.created_at),
      })),
      recentBookings: recentBookings.map((b) => ({
        id: Number(b.id),
        bookingRef: b.booking_ref,
        destinationName: b.destination_name,
        totalCost: Number(b.total_cost),
        status: b.status,
        userName: b.user_name,
        userEmail: b.user_email,
        createdAt: String(b.created_at),
      })),
    });
  } catch (error) {
    console.error('Admin dashboard error:', error);
    return res.status(500).json({ error: 'Unable to load admin statistics.' });
  }
});

// ============================================================================
// B. USER MANAGEMENT
// ============================================================================
adminRouter.get('/users', requireAdmin('users.manage'), async (req, res) => {
  try {
    const search = String(req.query.search || '').trim().toLowerCase();
    const verified = String(req.query.verified || 'ALL');
    const status = String(req.query.status || 'ALL');
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 15)));
    const offset = (page - 1) * limit;

    const where: string[] = ['1=1'];
    const params: any[] = [];
    if (search) {
      where.push('(LOWER(u.full_name) LIKE ? OR LOWER(u.email) LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }
    if (verified === '1' || verified === '0') {
      where.push('u.email_verified = ?');
      params.push(Number(verified));
    }
    if (status === 'ACTIVE' || status === 'SUSPENDED') {
      where.push('u.status = ?');
      params.push(status);
    }

    const whereSql = `WHERE ${where.join(' AND ')}`;
    const countRow = await db.queryOne<{ total: number }>(
      `SELECT COUNT(*) as total FROM users u ${whereSql}`,
      params
    );
    const rows = await db.query<any>(
      `SELECT u.*,
        (SELECT COUNT(*) FROM trips t WHERE t.user_id = u.id) as trip_count,
        (SELECT COUNT(*) FROM demo_bookings b WHERE b.user_id = u.id) as booking_count
       FROM users u
       ${whereSql}
       ORDER BY u.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    return res.json({
      items: rows.map((r) => ({
        ...toPublicUser(r),
        tripCount: Number(r.trip_count || 0),
        bookingCount: Number(r.booking_count || 0),
      })),
      total: Number(countRow?.total || 0),
      page,
      limit,
    });
  } catch (error) {
    console.error('Admin users list error:', error);
    return res.status(500).json({ error: 'Unable to load users.' });
  }
});

adminRouter.get('/users/:id', requireAdmin('users.manage'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const userRow = await db.queryOne<DbUserRow>('SELECT * FROM users WHERE id = ?', [id]);
    if (!userRow) return res.status(404).json({ error: 'User not found.' });

    const [trips, bookings] = await Promise.all([
      db.query<any>(
        `SELECT t.*, d.name as destination_name
         FROM trips t INNER JOIN destinations d ON d.id = t.destination_id
         WHERE t.user_id = ? ORDER BY t.created_at DESC`,
        [id]
      ),
      db.query<any>(
        'SELECT * FROM demo_bookings WHERE user_id = ? ORDER BY created_at DESC',
        [id]
      ),
    ]);

    return res.json({
      user: toPublicUser(userRow),
      trips: trips.map((t) => ({
        id: Number(t.id),
        sourceLocation: t.source_location,
        destinationName: t.destination_name,
        departureDate: t.departure_date,
        returnDate: t.return_date,
        travelers: Number(t.travelers),
        totalBudget: Number(t.total_budget),
        status: t.status,
        createdAt: String(t.created_at),
      })),
      bookings: bookings.map((b) => ({
        id: Number(b.id),
        bookingRef: b.booking_ref,
        sourceLocation: b.source_location,
        destinationName: b.destination_name,
        departureDate: b.departure_date,
        totalCost: Number(b.total_cost),
        status: b.status,
        createdAt: String(b.created_at),
      })),
    });
  } catch (error) {
    console.error('Admin user detail error:', error);
    return res.status(500).json({ error: 'Unable to load user details.' });
  }
});

adminRouter.patch('/users/:id/status', requireAdmin('users.manage'), async (req: AuthRequest, res) => {
  try {
    const targetId = Number(req.params.id);
    const nextStatus = req.body?.status === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE';
    if (targetId === req.user!.id) {
      return res.status(400).json({ error: 'You cannot suspend your own account.' });
    }
    const target = await db.queryOne<DbUserRow>('SELECT * FROM users WHERE id = ?', [targetId]);
    if (!target) return res.status(404).json({ error: 'User not found.' });
    if (target.role === 'SUPER_ADMIN' && req.user!.role !== 'SUPER_ADMIN') {
      return res.status(403).json({ error: 'Only a Super Admin can modify a Super Admin account.' });
    }

    await db.execute('UPDATE users SET status = ? WHERE id = ?', [nextStatus, targetId]);
    if (nextStatus === 'SUSPENDED') {
      await db.execute('DELETE FROM sessions WHERE user_id = ?', [targetId]);
    }

    await recordAuditLog({
      admin: req.user!,
      actionType: nextStatus === 'SUSPENDED' ? 'USER_SUSPENDED' : 'USER_REACTIVATED',
      resourceType: 'USER',
      resourceId: targetId,
      metadata: { targetEmail: target.email, nextStatus },
    });

    return res.json({ message: `Account marked as ${nextStatus}.` });
  } catch (error) {
    console.error('Update user status error:', error);
    return res.status(500).json({ error: 'Unable to update account status.' });
  }
});

// ============================================================================
// C. TRIP & BOOKING MANAGEMENT
// ============================================================================
adminRouter.get('/trips', requireAdmin('trips.manage'), async (req, res) => {
  try {
    const search = String(req.query.search || '').trim().toLowerCase();
    const status = String(req.query.status || 'ALL');
    const destinationId = Number(req.query.destinationId || 0);
    const where: string[] = ['1=1'];
    const params: any[] = [];

    if (search) {
      where.push('(LOWER(u.full_name) LIKE ? OR LOWER(u.email) LIKE ? OR LOWER(t.source_location) LIKE ? OR LOWER(d.name) LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
    }
    if (status === 'DRAFT' || status === 'SAVED' || status === 'BOOKED') {
      where.push('t.status = ?');
      params.push(status);
    }
    if (destinationId > 0) {
      where.push('t.destination_id = ?');
      params.push(destinationId);
    }

    const rows = await db.query<any>(
      `SELECT t.*, d.name as destination_name, u.full_name as user_name, u.email as user_email,
              tc.name as company_name, tr.route_name, h.name as hotel_name, rt.name as room_type_name
       FROM trips t
       INNER JOIN destinations d ON d.id = t.destination_id
       INNER JOIN users u ON u.id = t.user_id
       LEFT JOIN transport_options tr ON tr.id = t.transport_option_id
       LEFT JOIN transport_companies tc ON tc.id = tr.company_id
       LEFT JOIN hotels h ON h.id = t.hotel_id
       LEFT JOIN room_types rt ON rt.id = t.room_type_id
       WHERE ${where.join(' AND ')}
       ORDER BY t.created_at DESC LIMIT 100`,
      params
    );

    return res.json({
      items: rows.map((r) => ({
        id: Number(r.id),
        userId: Number(r.user_id),
        userName: r.user_name,
        userEmail: r.user_email,
        sourceLocation: r.source_location,
        destinationId: Number(r.destination_id),
        destinationName: r.destination_name,
        departureDate: r.departure_date,
        returnDate: r.return_date,
        tripType: r.trip_type,
        travelers: Number(r.travelers),
        nights: Number(r.nights),
        transportSummary: r.company_name ? `${r.company_name} — ${r.route_name}` : 'None selected',
        hotelName: r.hotel_name || 'None selected',
        roomTypeName: r.room_type_name || 'None',
        numRooms: Number(r.num_rooms),
        transportCost: Number(r.transport_cost),
        hotelCost: Number(r.hotel_cost),
        totalBudget: Number(r.total_budget),
        costPerPerson: Number(r.cost_per_person),
        status: r.status,
        createdAt: String(r.created_at),
      })),
    });
  } catch (error) {
    console.error('Admin trips error:', error);
    return res.status(500).json({ error: 'Unable to load trips.' });
  }
});

adminRouter.get('/bookings', requireAdmin('bookings.manage'), async (req, res) => {
  try {
    const search = String(req.query.search || '').trim().toLowerCase();
    const status = String(req.query.status || 'ALL');
    const where: string[] = ['1=1'];
    const params: any[] = [];
    if (search) {
      where.push('(LOWER(b.booking_ref) LIKE ? OR LOWER(u.full_name) LIKE ? OR LOWER(u.email) LIKE ? OR LOWER(b.destination_name) LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
    }
    if (status === 'CONFIRMED' || status === 'CANCELLED') {
      where.push('b.status = ?');
      params.push(status);
    }

    const rows = await db.query<any>(
      `SELECT b.*, u.full_name as user_name, u.email as user_email
       FROM demo_bookings b
       INNER JOIN users u ON u.id = b.user_id
       WHERE ${where.join(' AND ')}
       ORDER BY b.created_at DESC LIMIT 100`,
      params
    );

    return res.json({
      items: rows.map((b) => ({
        id: Number(b.id),
        bookingRef: b.booking_ref,
        tripId: b.trip_id ? Number(b.trip_id) : null,
        userId: Number(b.user_id),
        userName: b.user_name,
        userEmail: b.user_email,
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
        status: b.status,
        createdAt: String(b.created_at),
      })),
    });
  } catch (error) {
    console.error('Admin bookings error:', error);
    return res.status(500).json({ error: 'Unable to load demo bookings.' });
  }
});

// ============================================================================
// D. DESTINATION MANAGEMENT (FULL CRUD + REFERENTIAL ARCHIVE PROTECTION)
// ============================================================================
const destinationSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z.string().trim().min(2).max(140).optional(),
  division: z.string().trim().min(2).max(80),
  shortDescription: z.string().trim().min(10).max(320),
  description: z.string().trim().min(15).max(5000),
  locationInfo: z.string().trim().min(3).max(255),
  imageUrl: z.string().trim().min(1).max(512),
  isFeatured: z.boolean().default(false),
  isPopular: z.boolean().default(false),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).default('PUBLISHED'),
});

adminRouter.get('/destinations', requireAdmin('destinations.manage'), async (_req, res) => {
  try {
    const rows = await db.query<any>(
      `SELECT d.*,
        (SELECT COUNT(*) FROM trips t WHERE t.destination_id = d.id) as trip_count,
        (SELECT COUNT(*) FROM hotels h WHERE h.destination_id = d.id) as hotel_count
       FROM destinations d ORDER BY d.name ASC`
    );
    return res.json({
      items: rows.map((r) => ({
        id: Number(r.id),
        name: r.name,
        slug: r.slug,
        division: r.division,
        shortDescription: r.short_description,
        description: r.description,
        locationInfo: r.location_info,
        imageUrl: r.image_url,
        gallery: parseJsonSafe(r.gallery_json, []),
        isFeatured: Boolean(r.is_featured),
        isPopular: Boolean(r.is_popular),
        status: r.status,
        tripCount: Number(r.trip_count || 0),
        hotelCount: Number(r.hotel_count || 0),
      })),
    });
  } catch (error) {
    console.error('Admin destinations error:', error);
    return res.status(500).json({ error: 'Unable to load destinations.' });
  }
});

adminRouter.post('/destinations', requireAdmin('destinations.manage'), async (req: AuthRequest, res) => {
  try {
    const parsed = destinationSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid destination data.' });
    }
    if (!isSafeUrl(parsed.data.imageUrl)) {
      return res.status(400).json({ error: 'Image URL must use http, https, or a local path.' });
    }
    const slug = slugify(parsed.data.slug || parsed.data.name);
    const result = await db.execute(
      `INSERT INTO destinations (name, slug, division, short_description, description, location_info, image_url, gallery_json, is_featured, is_popular, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        parsed.data.name,
        slug,
        parsed.data.division,
        parsed.data.shortDescription,
        parsed.data.description,
        parsed.data.locationInfo,
        parsed.data.imageUrl,
        JSON.stringify([parsed.data.imageUrl]),
        parsed.data.isFeatured ? 1 : 0,
        parsed.data.isPopular ? 1 : 0,
        parsed.data.status,
      ]
    );
    invalidatePublicCache();
    await recordAuditLog({
      admin: req.user!,
      actionType: 'DESTINATION_CREATED',
      resourceType: 'DESTINATION',
      resourceId: result.insertId,
      metadata: { name: parsed.data.name, slug },
    });
    return res.status(201).json({ id: result.insertId, message: 'Destination created.' });
  } catch (error: any) {
    return res.status(400).json({ error: error?.message || 'Could not create destination.' });
  }
});

adminRouter.put('/destinations/:id', requireAdmin('destinations.manage'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const parsed = destinationSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid destination data.' });
    }
    if (!isSafeUrl(parsed.data.imageUrl)) {
      return res.status(400).json({ error: 'Invalid image URL.' });
    }
    const slug = slugify(parsed.data.slug || parsed.data.name);
    await db.execute(
      `UPDATE destinations SET
        name = ?, slug = ?, division = ?, short_description = ?, description = ?,
        location_info = ?, image_url = ?, is_featured = ?, is_popular = ?, status = ?
       WHERE id = ?`,
      [
        parsed.data.name,
        slug,
        parsed.data.division,
        parsed.data.shortDescription,
        parsed.data.description,
        parsed.data.locationInfo,
        parsed.data.imageUrl,
        parsed.data.isFeatured ? 1 : 0,
        parsed.data.isPopular ? 1 : 0,
        parsed.data.status,
        id,
      ]
    );
    invalidatePublicCache();
    await recordAuditLog({
      admin: req.user!,
      actionType: 'DESTINATION_UPDATED',
      resourceType: 'DESTINATION',
      resourceId: id,
      metadata: { name: parsed.data.name, status: parsed.data.status },
    });
    return res.json({ message: 'Destination updated.' });
  } catch (error: any) {
    return res.status(400).json({ error: error?.message || 'Could not update destination.' });
  }
});

adminRouter.delete('/destinations/:id', requireAdmin('destinations.manage'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const refs = await db.queryOne<{ t: number; h: number; tr: number }>(
      `SELECT
        (SELECT COUNT(*) FROM trips WHERE destination_id = ?) as t,
        (SELECT COUNT(*) FROM hotels WHERE destination_id = ?) as h,
        (SELECT COUNT(*) FROM transport_options WHERE destination_id = ?) as tr`,
      [id, id, id]
    );
    if (refs && (Number(refs.t) > 0 || Number(refs.h) > 0 || Number(refs.tr) > 0)) {
      // Soft-archive to preserve historical trips & relational integrity
      await db.execute("UPDATE destinations SET status = 'ARCHIVED' WHERE id = ?", [id]);
      invalidatePublicCache();
      await recordAuditLog({
        admin: req.user!,
        actionType: 'DESTINATION_ARCHIVED',
        resourceType: 'DESTINATION',
        resourceId: id,
        metadata: { reason: 'Referenced by trips, hotels, or transports' },
      });
      return res.json({
        archived: true,
        message: 'Destination has linked travel records, so it was archived safely instead of hard-deleted.',
      });
    }
    await db.execute('DELETE FROM destinations WHERE id = ?', [id]);
    invalidatePublicCache();
    await recordAuditLog({
      admin: req.user!,
      actionType: 'DESTINATION_DELETED',
      resourceType: 'DESTINATION',
      resourceId: id,
    });
    return res.json({ deleted: true, message: 'Destination deleted.' });
  } catch (error) {
    console.error('Delete destination error:', error);
    return res.status(500).json({ error: 'Unable to remove destination.' });
  }
});

// ============================================================================
// E. TRANSPORT CMS (COMPANIES & ROUTE OPTIONS)
// ============================================================================
adminRouter.get('/transport', requireAdmin('transport.manage'), async (_req, res) => {
  try {
    const [companies, options] = await Promise.all([
      db.query<any>('SELECT * FROM transport_companies ORDER BY category ASC, name ASC'),
      db.query<any>(
        `SELECT t.*, c.name as company_name, d.name as destination_name
         FROM transport_options t
         INNER JOIN transport_companies c ON c.id = t.company_id
         INNER JOIN destinations d ON d.id = t.destination_id
         ORDER BY d.name ASC, t.source_city ASC, t.estimated_price ASC`
      ),
    ]);
    return res.json({
      companies: companies.map((c) => ({
        id: Number(c.id),
        name: c.name,
        category: c.category,
        logoUrl: c.logo_url,
        description: c.description,
        isActive: Boolean(c.is_active),
      })),
      options: options.map((t) => ({
        id: Number(t.id),
        companyId: Number(t.company_id),
        companyName: t.company_name,
        sourceCity: t.source_city,
        destinationId: Number(t.destination_id),
        destinationName: t.destination_name,
        category: t.category,
        routeName: t.route_name,
        estimatedPrice: Number(t.estimated_price),
        durationText: t.duration_text,
        description: t.description,
        isActive: Boolean(t.is_active),
      })),
    });
  } catch (error) {
    console.error('Admin transport fetch error:', error);
    return res.status(500).json({ error: 'Unable to load transport catalog.' });
  }
});

const transportOptionSchema = z.object({
  companyId: z.coerce.number().int().positive(),
  sourceCity: z.string().trim().min(2).max(100),
  destinationId: z.coerce.number().int().positive(),
  category: z.enum(['BUS', 'TRAIN', 'AIRPLANE']),
  routeName: z.string().trim().min(2).max(180),
  estimatedPrice: z.coerce.number().positive(),
  durationText: z.string().trim().min(2).max(80),
  description: z.string().trim().max(500).optional().nullable(),
  isActive: z.boolean().default(true),
});

adminRouter.post('/transport-companies', requireAdmin('transport.manage'), async (req: AuthRequest, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    const category = String(req.body?.category || 'BUS').toUpperCase();
    const description = String(req.body?.description || '').trim();
    if (name.length < 2 || !['BUS', 'TRAIN', 'AIRPLANE'].includes(category)) {
      return res.status(400).json({ error: 'Valid company name and transport category required.' });
    }
    const result = await db.execute(
      'INSERT INTO transport_companies (name, category, description, is_active) VALUES (?, ?, ?, 1)',
      [name, category, description || null]
    );
    await recordAuditLog({
      admin: req.user!,
      actionType: 'TRANSPORT_COMPANY_CREATED',
      resourceType: 'TRANSPORT_COMPANY',
      resourceId: result.insertId,
      metadata: { name, category },
    });
    return res.status(201).json({ id: result.insertId, message: 'Transport company added.' });
  } catch (error) {
    return res.status(500).json({ error: 'Unable to create transport company.' });
  }
});

adminRouter.post('/transport', requireAdmin('transport.manage'), async (req: AuthRequest, res) => {
  try {
    const parsed = transportOptionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid transport option.' });
    }
    const result = await db.execute(
      `INSERT INTO transport_options (company_id, source_city, destination_id, category, route_name, estimated_price, duration_text, description, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        parsed.data.companyId,
        parsed.data.sourceCity,
        parsed.data.destinationId,
        parsed.data.category,
        parsed.data.routeName,
        parsed.data.estimatedPrice,
        parsed.data.durationText,
        parsed.data.description || null,
        parsed.data.isActive ? 1 : 0,
      ]
    );
    await recordAuditLog({
      admin: req.user!,
      actionType: 'TRANSPORT_OPTION_CREATED',
      resourceType: 'TRANSPORT_OPTION',
      resourceId: result.insertId,
      metadata: { routeName: parsed.data.routeName, estimatedPrice: parsed.data.estimatedPrice },
    });
    return res.status(201).json({ id: result.insertId, message: 'Sample transport option created.' });
  } catch (error: any) {
    return res.status(400).json({ error: error?.message || 'Unable to create transport option.' });
  }
});

adminRouter.put('/transport/:id', requireAdmin('transport.manage'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const parsed = transportOptionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid transport option.' });
    }
    await db.execute(
      `UPDATE transport_options SET
        company_id = ?, source_city = ?, destination_id = ?, category = ?,
        route_name = ?, estimated_price = ?, duration_text = ?, description = ?, is_active = ?
       WHERE id = ?`,
      [
        parsed.data.companyId,
        parsed.data.sourceCity,
        parsed.data.destinationId,
        parsed.data.category,
        parsed.data.routeName,
        parsed.data.estimatedPrice,
        parsed.data.durationText,
        parsed.data.description || null,
        parsed.data.isActive ? 1 : 0,
        id,
      ]
    );
    await recordAuditLog({
      admin: req.user!,
      actionType: 'TRANSPORT_OPTION_UPDATED',
      resourceType: 'TRANSPORT_OPTION',
      resourceId: id,
      metadata: { routeName: parsed.data.routeName, estimatedPrice: parsed.data.estimatedPrice },
    });
    return res.json({ message: 'Transport option updated.' });
  } catch (error: any) {
    return res.status(400).json({ error: error?.message || 'Unable to update transport option.' });
  }
});

adminRouter.delete('/transport/:id', requireAdmin('transport.manage'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db.execute('UPDATE transport_options SET is_active = 0 WHERE id = ?', [id]);
    await recordAuditLog({
      admin: req.user!,
      actionType: 'TRANSPORT_OPTION_DEACTIVATED',
      resourceType: 'TRANSPORT_OPTION',
      resourceId: id,
    });
    return res.json({ message: 'Transport option deactivated.' });
  } catch (error) {
    return res.status(500).json({ error: 'Unable to deactivate transport option.' });
  }
});

// ============================================================================
// F. HOTEL & ROOM TYPE CMS
// ============================================================================
const hotelSchema = z.object({
  destinationId: z.coerce.number().int().positive(),
  name: z.string().trim().min(2).max(160),
  locationInfo: z.string().trim().min(3).max(255),
  description: z.string().trim().min(10).max(2000),
  imageUrl: z.string().trim().min(1).max(512),
  ratingLabel: z.string().trim().min(2).max(40).default('4-Star Sample'),
  isActive: z.boolean().default(true),
});

const roomTypeSchema = z.object({
  hotelId: z.coerce.number().int().positive(),
  name: z.string().trim().min(2).max(140),
  bedsPerRoom: z.coerce.number().int().min(1).max(10),
  maxGuests: z.coerce.number().int().min(1).max(20),
  pricePerNight: z.coerce.number().positive(),
  description: z.string().trim().max(500).optional().nullable(),
  isActive: z.boolean().default(true),
});

adminRouter.get('/hotels', requireAdmin('hotels.manage'), async (_req, res) => {
  try {
    const [hotels, rooms] = await Promise.all([
      db.query<any>(
        `SELECT h.*, d.name as destination_name
         FROM hotels h INNER JOIN destinations d ON d.id = h.destination_id
         ORDER BY d.name ASC, h.name ASC`
      ),
      db.query<any>(
        `SELECT r.*, h.name as hotel_name FROM room_types r
         INNER JOIN hotels h ON h.id = r.hotel_id
         ORDER BY h.name ASC, r.price_per_night ASC`
      ),
    ]);
    return res.json({
      hotels: hotels.map((h) => ({
        id: Number(h.id),
        destinationId: Number(h.destination_id),
        destinationName: h.destination_name,
        name: h.name,
        locationInfo: h.location_info,
        description: h.description,
        imageUrl: h.image_url,
        ratingLabel: h.rating_label,
        isActive: Boolean(h.is_active),
      })),
      roomTypes: rooms.map((r) => ({
        id: Number(r.id),
        hotelId: Number(r.hotel_id),
        hotelName: r.hotel_name,
        name: r.name,
        bedsPerRoom: Number(r.beds_per_room),
        maxGuests: Number(r.max_guests),
        pricePerNight: Number(r.price_per_night),
        description: r.description,
        isActive: Boolean(r.is_active),
      })),
    });
  } catch (error) {
    return res.status(500).json({ error: 'Unable to load hotels and room types.' });
  }
});

adminRouter.post('/hotels', requireAdmin('hotels.manage'), async (req: AuthRequest, res) => {
  try {
    const parsed = hotelSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
    if (!isSafeUrl(parsed.data.imageUrl)) return res.status(400).json({ error: 'Invalid image URL.' });
    const result = await db.execute(
      `INSERT INTO hotels (destination_id, name, location_info, description, image_url, rating_label, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        parsed.data.destinationId,
        parsed.data.name,
        parsed.data.locationInfo,
        parsed.data.description,
        parsed.data.imageUrl,
        parsed.data.ratingLabel,
        parsed.data.isActive ? 1 : 0,
      ]
    );
    await recordAuditLog({
      admin: req.user!,
      actionType: 'HOTEL_CREATED',
      resourceType: 'HOTEL',
      resourceId: result.insertId,
      metadata: { name: parsed.data.name },
    });
    return res.status(201).json({ id: result.insertId, message: 'Sample hotel created.' });
  } catch (error: any) {
    return res.status(400).json({ error: error?.message || 'Unable to create hotel.' });
  }
});

adminRouter.put('/hotels/:id', requireAdmin('hotels.manage'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const parsed = hotelSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
    if (!isSafeUrl(parsed.data.imageUrl)) return res.status(400).json({ error: 'Invalid image URL.' });
    await db.execute(
      `UPDATE hotels SET destination_id = ?, name = ?, location_info = ?, description = ?, image_url = ?, rating_label = ?, is_active = ? WHERE id = ?`,
      [
        parsed.data.destinationId,
        parsed.data.name,
        parsed.data.locationInfo,
        parsed.data.description,
        parsed.data.imageUrl,
        parsed.data.ratingLabel,
        parsed.data.isActive ? 1 : 0,
        id,
      ]
    );
    await recordAuditLog({
      admin: req.user!,
      actionType: 'HOTEL_UPDATED',
      resourceType: 'HOTEL',
      resourceId: id,
      metadata: { name: parsed.data.name },
    });
    return res.json({ message: 'Hotel updated.' });
  } catch (error: any) {
    return res.status(400).json({ error: error?.message || 'Unable to update hotel.' });
  }
});

adminRouter.post('/room-types', requireAdmin('hotels.manage'), async (req: AuthRequest, res) => {
  try {
    const parsed = roomTypeSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
    const result = await db.execute(
      `INSERT INTO room_types (hotel_id, name, beds_per_room, max_guests, price_per_night, description, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        parsed.data.hotelId,
        parsed.data.name,
        parsed.data.bedsPerRoom,
        parsed.data.maxGuests,
        parsed.data.pricePerNight,
        parsed.data.description || null,
        parsed.data.isActive ? 1 : 0,
      ]
    );
    await recordAuditLog({
      admin: req.user!,
      actionType: 'ROOM_TYPE_CREATED',
      resourceType: 'ROOM_TYPE',
      resourceId: result.insertId,
      metadata: { name: parsed.data.name, pricePerNight: parsed.data.pricePerNight },
    });
    return res.status(201).json({ id: result.insertId, message: 'Room type added.' });
  } catch (error: any) {
    return res.status(400).json({ error: error?.message || 'Unable to create room type.' });
  }
});

adminRouter.put('/room-types/:id', requireAdmin('hotels.manage'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const parsed = roomTypeSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
    await db.execute(
      `UPDATE room_types SET hotel_id = ?, name = ?, beds_per_room = ?, max_guests = ?, price_per_night = ?, description = ?, is_active = ? WHERE id = ?`,
      [
        parsed.data.hotelId,
        parsed.data.name,
        parsed.data.bedsPerRoom,
        parsed.data.maxGuests,
        parsed.data.pricePerNight,
        parsed.data.description || null,
        parsed.data.isActive ? 1 : 0,
        id,
      ]
    );
    await recordAuditLog({
      admin: req.user!,
      actionType: 'ROOM_TYPE_UPDATED',
      resourceType: 'ROOM_TYPE',
      resourceId: id,
      metadata: { name: parsed.data.name, pricePerNight: parsed.data.pricePerNight },
    });
    return res.json({ message: 'Room type updated.' });
  } catch (error: any) {
    return res.status(400).json({ error: error?.message || 'Unable to update room type.' });
  }
});

// ============================================================================
// G. ADVANCED DYNAMIC CMS (PAGES, SECTIONS, DRAFT/PUBLISH, REORDER, CACHE)
// ============================================================================
adminRouter.get('/cms/pages', requireAdmin('cms.manage'), async (_req, res) => {
  try {
    const pages = await db.query<any>(
      `SELECT p.*, (SELECT COUNT(*) FROM cms_sections s WHERE s.page_id = p.id) as section_count
       FROM cms_pages p ORDER BY p.id ASC`
    );
    return res.json({
      items: pages.map((p) => ({
        id: Number(p.id),
        title: p.title,
        slug: p.slug,
        metaTitle: p.meta_title,
        metaDescription: p.meta_description,
        status: p.status,
        publishedAt: p.published_at,
        sectionCount: Number(p.section_count || 0),
        updatedAt: String(p.updated_at),
      })),
    });
  } catch (error) {
    return res.status(500).json({ error: 'Unable to load CMS pages.' });
  }
});

adminRouter.get('/cms/pages/:id', requireAdmin('cms.manage'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const page = await db.queryOne<any>('SELECT * FROM cms_pages WHERE id = ?', [id]);
    if (!page) return res.status(404).json({ error: 'CMS page not found.' });
    const sections = await db.query<any>(
      'SELECT * FROM cms_sections WHERE page_id = ? ORDER BY sort_order ASC, id ASC',
      [id]
    );
    return res.json({
      page: {
        id: Number(page.id),
        title: page.title,
        slug: page.slug,
        metaTitle: page.meta_title,
        metaDescription: page.meta_description,
        status: page.status,
        publishedAt: page.published_at,
        updatedAt: String(page.updated_at),
        sections: sections.map((s) => ({
          id: Number(s.id),
          pageId: Number(s.page_id),
          sectionKey: s.section_key,
          sectionType: s.section_type,
          title: s.title,
          sortOrder: Number(s.sort_order),
          isVisible: Boolean(s.is_visible),
          draftContent: parseJsonSafe(s.draft_content_json, {}),
          publishedContent: parseJsonSafe(s.published_content_json, null),
          status: s.status,
          updatedAt: String(s.updated_at),
        })),
      },
    });
  } catch (error) {
    return res.status(500).json({ error: 'Unable to load CMS page.' });
  }
});

adminRouter.post('/cms/pages', requireAdmin('cms.manage'), async (req: AuthRequest, res) => {
  try {
    const title = String(req.body?.title || '').trim();
    const slug = slugify(String(req.body?.slug || title));
    const metaTitle = String(req.body?.metaTitle || title).trim();
    const metaDescription = String(req.body?.metaDescription || '').trim();
    if (title.length < 2 || slug.length < 2) {
      return res.status(400).json({ error: 'Page title and slug are required.' });
    }
    const resInsert = await db.execute(
      `INSERT INTO cms_pages (title, slug, meta_title, meta_description, status) VALUES (?, ?, ?, ?, 'DRAFT')`,
      [title, slug, metaTitle, metaDescription]
    );
    await recordAuditLog({
      admin: req.user!,
      actionType: 'CMS_PAGE_CREATED',
      resourceType: 'CMS_PAGE',
      resourceId: resInsert.insertId,
      metadata: { title, slug },
    });
    return res.status(201).json({ id: resInsert.insertId, message: 'CMS page created as draft.' });
  } catch (error: any) {
    return res.status(400).json({ error: error?.message || 'Unable to create CMS page.' });
  }
});

adminRouter.put('/cms/pages/:id', requireAdmin('cms.manage'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const title = String(req.body?.title || '').trim();
    const slug = slugify(String(req.body?.slug || title));
    const metaTitle = String(req.body?.metaTitle || title).trim();
    const metaDescription = String(req.body?.metaDescription || '').trim();
    await db.execute(
      'UPDATE cms_pages SET title = ?, slug = ?, meta_title = ?, meta_description = ? WHERE id = ?',
      [title, slug, metaTitle, metaDescription, id]
    );
    invalidatePublicCache();
    return res.json({ message: 'Page metadata saved.' });
  } catch (error: any) {
    return res.status(400).json({ error: error?.message || 'Unable to save page metadata.' });
  }
});

// Add a new structured section to a page
adminRouter.post('/cms/pages/:id/sections', requireAdmin('cms.manage'), async (req: AuthRequest, res) => {
  try {
    const pageId = Number(req.params.id);
    const sectionType = String(req.body?.sectionType || 'TEXT').toUpperCase();
    const title = String(req.body?.title || 'New Section').trim();
    const draftContent = req.body?.draftContent || { heading: title, body: 'Edit this section content.' };

    const maxOrder = await db.queryOne<{ m: number }>(
      'SELECT COALESCE(MAX(sort_order), 0) as m FROM cms_sections WHERE page_id = ?',
      [pageId]
    );
    const sortOrder = Number(maxOrder?.m || 0) + 1;
    const sectionKey = `${slugify(title)}_${Date.now().toString(36)}`;

    const insertRes = await db.execute(
      `INSERT INTO cms_sections (page_id, section_key, section_type, title, sort_order, is_visible, draft_content_json, published_content_json, status)
       VALUES (?, ?, ?, ?, ?, 1, ?, NULL, 'DRAFT')`,
      [pageId, sectionKey, sectionType, title, sortOrder, JSON.stringify(draftContent)]
    );

    return res.status(201).json({ id: insertRes.insertId, message: 'Draft section added.' });
  } catch (error) {
    return res.status(500).json({ error: 'Unable to add section.' });
  }
});

// Save section draft (or toggle visibility / publish single section)
adminRouter.put('/cms/sections/:id', requireAdmin('cms.manage'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const title = String(req.body?.title || '').trim();
    const isVisible = req.body?.isVisible !== false;
    const draftContent = req.body?.draftContent || {};
    const publishNow = Boolean(req.body?.publishNow);

    if (publishNow) {
      await db.execute(
        `UPDATE cms_sections SET title = ?, is_visible = ?, draft_content_json = ?, published_content_json = ?, status = 'PUBLISHED' WHERE id = ?`,
        [title, isVisible ? 1 : 0, JSON.stringify(draftContent), JSON.stringify(draftContent), id]
      );
      invalidatePublicCache();
      await recordAuditLog({
        admin: req.user!,
        actionType: 'CMS_SECTION_PUBLISHED',
        resourceType: 'CMS_SECTION',
        resourceId: id,
        metadata: { title },
      });
      return res.json({ message: 'Section saved and published to the live website.' });
    } else {
      await db.execute(
        `UPDATE cms_sections SET title = ?, is_visible = ?, draft_content_json = ? WHERE id = ?`,
        [title, isVisible ? 1 : 0, JSON.stringify(draftContent), id]
      );
      invalidatePublicCache();
      return res.json({ message: 'Section draft saved.' });
    }
  } catch (error) {
    console.error('Update CMS section error:', error);
    return res.status(500).json({ error: 'Unable to update CMS section.' });
  }
});

adminRouter.delete('/cms/sections/:id', requireAdmin('cms.manage'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db.execute('DELETE FROM cms_sections WHERE id = ?', [id]);
    invalidatePublicCache();
    await recordAuditLog({
      admin: req.user!,
      actionType: 'CMS_SECTION_DELETED',
      resourceType: 'CMS_SECTION',
      resourceId: id,
    });
    return res.json({ message: 'Section removed.' });
  } catch (error) {
    return res.status(500).json({ error: 'Unable to remove section.' });
  }
});

// Reorder CMS sections
adminRouter.post('/cms/sections/reorder', requireAdmin('cms.manage'), async (req: AuthRequest, res) => {
  try {
    const orderedIds = Array.isArray(req.body?.orderedIds) ? req.body.orderedIds : [];
    await db.transaction(async (tx) => {
      for (let i = 0; i < orderedIds.length; i++) {
        await tx.execute('UPDATE cms_sections SET sort_order = ? WHERE id = ?', [
          i + 1,
          Number(orderedIds[i]),
        ]);
      }
    });
    invalidatePublicCache();
    await recordAuditLog({
      admin: req.user!,
      actionType: 'CMS_SECTIONS_REORDERED',
      resourceType: 'CMS_SECTION',
      metadata: { count: orderedIds.length },
    });
    return res.json({ message: 'Section order updated.' });
  } catch (error) {
    return res.status(500).json({ error: 'Unable to reorder sections.' });
  }
});

// Publish entire CMS page + all visible draft sections & invalidate public cache
adminRouter.post('/cms/pages/:id/publish', requireAdmin('cms.manage'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const nowExpr = db.driver === 'mysql' ? 'NOW()' : "datetime('now')";
    await db.transaction(async (tx) => {
      await tx.execute(
        `UPDATE cms_pages SET status = 'PUBLISHED', published_at = ${nowExpr} WHERE id = ?`,
        [id]
      );
      await tx.execute(
        `UPDATE cms_sections SET published_content_json = draft_content_json, status = 'PUBLISHED' WHERE page_id = ?`,
        [id]
      );
    });
    invalidatePublicCache();
    await recordAuditLog({
      admin: req.user!,
      actionType: 'CMS_PAGE_PUBLISHED',
      resourceType: 'CMS_PAGE',
      resourceId: id,
    });
    return res.json({ message: 'Page and all sections published live. Public cache invalidated.' });
  } catch (error) {
    console.error('Publish CMS page error:', error);
    return res.status(500).json({ error: 'Unable to publish CMS page.' });
  }
});

adminRouter.post('/cms/pages/:id/unpublish', requireAdmin('cms.manage'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db.execute("UPDATE cms_pages SET status = 'UNPUBLISHED' WHERE id = ?", [id]);
    invalidatePublicCache();
    await recordAuditLog({
      admin: req.user!,
      actionType: 'CMS_PAGE_UNPUBLISHED',
      resourceType: 'CMS_PAGE',
      resourceId: id,
    });
    return res.json({ message: 'Page unpublished from public site.' });
  } catch (error) {
    return res.status(500).json({ error: 'Unable to unpublish page.' });
  }
});

// ============================================================================
// H. MEDIA LIBRARY (MAGIC-BYTE VERIFIED UPLOAD + REFERENCE-SAFE DELETE)
// ============================================================================
adminRouter.get('/media', requireAdmin('media.manage'), async (req, res) => {
  try {
    const search = String(req.query.search || '').trim().toLowerCase();
    const rows = search
      ? await db.query<any>(
          'SELECT * FROM cms_media WHERE LOWER(title) LIKE ? OR LOWER(alt_text) LIKE ? ORDER BY created_at DESC',
          [`%${search}%`, `%${search}%`]
        )
      : await db.query<any>('SELECT * FROM cms_media ORDER BY created_at DESC');

    return res.json({
      items: rows.map((m) => ({
        id: Number(m.id),
        title: m.title,
        altText: m.alt_text,
        fileName: m.file_name,
        fileUrl: m.file_url,
        mimeType: m.mime_type,
        sizeBytes: Number(m.size_bytes),
        uploadedBy: m.uploaded_by ? Number(m.uploaded_by) : null,
        createdAt: String(m.created_at),
      })),
    });
  } catch (error) {
    return res.status(500).json({ error: 'Unable to load media library.' });
  }
});

adminRouter.post(
  '/media',
  requireAdmin('media.manage'),
  upload.single('file'),
  async (req: AuthRequest, res) => {
    try {
      const file = req.file;
      if (!file) {
        return res.status(400).json({ error: 'Please choose an image file (JPEG, PNG, or WebP, max 5MB).' });
      }
      const detected = detectImageType(file.buffer);
      if (!detected) {
        return res.status(400).json({
          error: 'Invalid image content. Only authentic JPEG, PNG, or WebP images are permitted.',
        });
      }

      const uploadDir = path.resolve(process.cwd(), 'public', 'uploads');
      fs.mkdirSync(uploadDir, { recursive: true });
      const safeName = `media_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${detected.ext}`;
      const resolvedPath = path.resolve(uploadDir, safeName);
      if (!resolvedPath.startsWith(uploadDir + path.sep)) {
        return res.status(400).json({ error: 'Invalid upload destination path.' });
      }

      fs.writeFileSync(resolvedPath, file.buffer);
      const fileUrl = `/uploads/${safeName}`;
      const title = String(req.body?.title || file.originalname.replace(/\.[^.]+$/, '')).trim().slice(0, 180);
      const altText = String(req.body?.altText || title).trim().slice(0, 255);

      const insertRes = await db.execute(
        `INSERT INTO cms_media (title, alt_text, file_name, file_url, mime_type, size_bytes, uploaded_by)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [title, altText, safeName, fileUrl, detected.mime, file.size, req.user!.id]
      );

      await recordAuditLog({
        admin: req.user!,
        actionType: 'MEDIA_UPLOADED',
        resourceType: 'CMS_MEDIA',
        resourceId: insertRes.insertId,
        metadata: { fileName: safeName, mimeType: detected.mime, sizeBytes: file.size },
      });

      return res.status(201).json({
        id: insertRes.insertId,
        fileUrl,
        message: 'Image verified and uploaded to Media Library.',
      });
    } catch (error) {
      console.error('Media upload error:', error);
      return res.status(500).json({ error: 'Unable to upload image.' });
    }
  }
);

adminRouter.delete('/media/:id', requireAdmin('media.manage'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const media = await db.queryOne<{ id: number; file_url: string; file_name: string }>(
      'SELECT id, file_url, file_name FROM cms_media WHERE id = ?',
      [id]
    );
    if (!media) return res.status(404).json({ error: 'Media item not found.' });

    // Check active references across destinations, hotels, and CMS sections
    const [destRef, hotelRef, cmsRef] = await Promise.all([
      db.queryOne<{ c: number }>('SELECT COUNT(*) as c FROM destinations WHERE image_url = ?', [media.file_url]),
      db.queryOne<{ c: number }>('SELECT COUNT(*) as c FROM hotels WHERE image_url = ?', [media.file_url]),
      db.queryOne<{ c: number }>(
        'SELECT COUNT(*) as c FROM cms_sections WHERE draft_content_json LIKE ? OR published_content_json LIKE ?',
        [`%${media.file_url}%`, `%${media.file_url}%`]
      ),
    ]);

    if (
      (destRef && Number(destRef.c) > 0) ||
      (hotelRef && Number(hotelRef.c) > 0) ||
      (cmsRef && Number(cmsRef.c) > 0)
    ) {
      return res.status(409).json({
        error: 'This image is actively referenced by a destination, hotel, or CMS section. Update references before deleting.',
      });
    }

    await db.execute('DELETE FROM cms_media WHERE id = ?', [id]);
    if (media.file_url.startsWith('/uploads/')) {
      const uploadDir = path.resolve(process.cwd(), 'public', 'uploads');
      const target = path.resolve(uploadDir, path.basename(media.file_url));
      if (target.startsWith(uploadDir + path.sep) && fs.existsSync(target)) {
        fs.unlinkSync(target);
      }
    }

    await recordAuditLog({
      admin: req.user!,
      actionType: 'MEDIA_DELETED',
      resourceType: 'CMS_MEDIA',
      resourceId: id,
    });
    return res.json({ message: 'Unused media deleted.' });
  } catch (error) {
    return res.status(500).json({ error: 'Unable to delete media.' });
  }
});

// ============================================================================
// I. NAVIGATION, FOOTER & GLOBAL WEBSITE SETTINGS
// ============================================================================
adminRouter.get('/navigation', requireAdmin('navigation.manage'), async (_req, res) => {
  const items = await db.query<any>('SELECT * FROM navigation_items ORDER BY sort_order ASC, id ASC');
  return res.json({
    items: items.map((n) => ({
      id: Number(n.id),
      label: n.label,
      url: n.url,
      parentId: n.parent_id ? Number(n.parent_id) : null,
      sortOrder: Number(n.sort_order),
      isEnabled: Boolean(n.is_enabled),
    })),
  });
});

adminRouter.put('/navigation', requireAdmin('navigation.manage'), async (req: AuthRequest, res) => {
  try {
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    for (const item of items) {
      if (!isSafeUrl(item.url)) {
        return res.status(400).json({ error: `Unsafe URL detected for item "${item.label}".` });
      }
    }
    await db.transaction(async (tx) => {
      await tx.execute('DELETE FROM navigation_items');
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        await tx.execute(
          'INSERT INTO navigation_items (label, url, parent_id, sort_order, is_enabled) VALUES (?, ?, NULL, ?, ?)',
          [String(it.label).trim(), String(it.url).trim(), i + 1, it.isEnabled !== false ? 1 : 0]
        );
      }
    });
    invalidatePublicCache();
    await recordAuditLog({
      admin: req.user!,
      actionType: 'NAVIGATION_UPDATED',
      resourceType: 'NAVIGATION',
      metadata: { count: items.length },
    });
    return res.json({ message: 'Navigation updated and published.' });
  } catch (error) {
    return res.status(500).json({ error: 'Unable to save navigation.' });
  }
});

adminRouter.get('/footer', requireAdmin('footer.manage'), async (_req, res) => {
  const footer = await db.queryOne<any>('SELECT * FROM footer_settings ORDER BY id ASC LIMIT 1');
  if (!footer) return res.json({ footer: null });
  return res.json({
    footer: {
      id: Number(footer.id),
      description: footer.description,
      links: parseJsonSafe(footer.links_json, []),
      contactEmail: footer.contact_email,
      contactPhone: footer.contact_phone,
      contactAddress: footer.contact_address,
      social: parseJsonSafe(footer.social_json, []),
      copyrightText: footer.copyright_text,
      isVisible: Boolean(footer.is_visible),
    },
  });
});

adminRouter.put('/footer', requireAdmin('footer.manage'), async (req: AuthRequest, res) => {
  try {
    const body = req.body || {};
    const existing = await db.queryOne<{ id: number }>('SELECT id FROM footer_settings ORDER BY id ASC LIMIT 1');
    if (existing) {
      await db.execute(
        `UPDATE footer_settings SET description = ?, links_json = ?, contact_email = ?, contact_phone = ?, contact_address = ?, social_json = ?, copyright_text = ?, is_visible = ? WHERE id = ?`,
        [
          String(body.description || ''),
          JSON.stringify(Array.isArray(body.links) ? body.links : []),
          String(body.contactEmail || ''),
          String(body.contactPhone || ''),
          String(body.contactAddress || ''),
          JSON.stringify(Array.isArray(body.social) ? body.social : []),
          String(body.copyrightText || ''),
          body.isVisible !== false ? 1 : 0,
          existing.id,
        ]
      );
    }
    invalidatePublicCache();
    await recordAuditLog({
      admin: req.user!,
      actionType: 'FOOTER_UPDATED',
      resourceType: 'FOOTER',
    });
    return res.json({ message: 'Footer settings updated.' });
  } catch (error) {
    return res.status(500).json({ error: 'Unable to update footer settings.' });
  }
});

adminRouter.get('/settings', requireAdmin('settings.manage'), async (_req, res) => {
  const s = await db.queryOne<any>('SELECT * FROM website_settings ORDER BY id ASC LIMIT 1');
  if (!s) return res.json({ settings: null });
  return res.json({
    settings: {
      id: Number(s.id),
      siteName: s.site_name,
      tagline: s.tagline,
      logoUrl: s.logo_url,
      faviconUrl: s.favicon_url,
      contactEmail: s.contact_email,
      contactPhone: s.contact_phone,
      social: parseJsonSafe(s.social_json, []),
      defaultMetaTitle: s.default_meta_title,
      defaultMetaDescription: s.default_meta_description,
    },
  });
});

adminRouter.put('/settings', requireAdmin('settings.manage'), async (req: AuthRequest, res) => {
  try {
    const body = req.body || {};
    const existing = await db.queryOne<{ id: number }>('SELECT id FROM website_settings ORDER BY id ASC LIMIT 1');
    if (existing) {
      await db.execute(
        `UPDATE website_settings SET site_name = ?, tagline = ?, logo_url = ?, favicon_url = ?, contact_email = ?, contact_phone = ?, default_meta_title = ?, default_meta_description = ? WHERE id = ?`,
        [
          String(body.siteName || 'GhuriGo'),
          String(body.tagline || ''),
          body.logoUrl || null,
          body.faviconUrl || null,
          String(body.contactEmail || ''),
          String(body.contactPhone || ''),
          String(body.defaultMetaTitle || ''),
          String(body.defaultMetaDescription || ''),
          existing.id,
        ]
      );
    }
    invalidatePublicCache();
    await recordAuditLog({
      admin: req.user!,
      actionType: 'SETTINGS_UPDATED',
      resourceType: 'WEBSITE_SETTINGS',
      metadata: { siteName: body.siteName },
    });
    return res.json({ message: 'Global website settings saved.' });
  } catch (error) {
    return res.status(500).json({ error: 'Unable to update website settings.' });
  }
});

// ============================================================================
// J. ROLES & PERMISSIONS (SUPER ADMIN ONLY)
// ============================================================================
adminRouter.get('/roles/admins', requireSuperAdmin, async (_req, res) => {
  try {
    const rows = await db.query<DbUserRow>(
      "SELECT * FROM users WHERE role IN ('ADMIN', 'SUPER_ADMIN') ORDER BY role DESC, created_at ASC"
    );
    return res.json({
      admins: rows.map(toPublicUser),
      availablePermissions: [...ALL_ADMIN_PERMISSIONS],
    });
  } catch (error) {
    return res.status(500).json({ error: 'Unable to load administrators.' });
  }
});

const createAdminSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(191),
  password: z.string().min(8).max(128).optional(),
  role: z.enum(['ADMIN', 'SUPER_ADMIN']).default('ADMIN'),
  permissions: z.array(z.string()).default(['dashboard.view']),
});

adminRouter.post('/roles/admins', requireSuperAdmin, async (req: AuthRequest, res) => {
  try {
    const parsed = createAdminSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid admin details.' });
    }
    const email = parsed.data.email.toLowerCase();
    const allowedSet = new Set<string>(ALL_ADMIN_PERMISSIONS);
    const cleanPerms =
      parsed.data.role === 'SUPER_ADMIN'
        ? [...ALL_ADMIN_PERMISSIONS]
        : parsed.data.permissions.filter((p) => allowedSet.has(p));

    const existing = await db.queryOne<DbUserRow>('SELECT * FROM users WHERE email = ?', [email]);
    if (existing) {
      // Promote existing registered user to ADMIN/SUPER_ADMIN with specified permissions
      await db.execute(
        'UPDATE users SET role = ?, permissions_json = ?, email_verified = 1, status = ? WHERE id = ?',
        [parsed.data.role, JSON.stringify(cleanPerms), 'ACTIVE', existing.id]
      );
      await recordAuditLog({
        admin: req.user!,
        actionType: 'ADMIN_ROLE_ASSIGNED',
        resourceType: 'USER',
        resourceId: existing.id,
        metadata: { email, role: parsed.data.role, permissions: cleanPerms },
      });
      return res.json({ message: `Updated ${email} to ${parsed.data.role}.` });
    }

    if (!parsed.data.password) {
      return res.status(400).json({
        error: 'A temporary password (at least 8 characters) is required when creating a brand-new administrator account.',
      });
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    const insertRes = await db.execute(
      `INSERT INTO users (full_name, email, password_hash, role, permissions_json, email_verified, status)
       VALUES (?, ?, ?, ?, ?, 1, 'ACTIVE')`,
      [parsed.data.fullName, email, passwordHash, parsed.data.role, JSON.stringify(cleanPerms)]
    );

    await recordAuditLog({
      admin: req.user!,
      actionType: 'ADMIN_CREATED',
      resourceType: 'USER',
      resourceId: insertRes.insertId,
      metadata: { email, role: parsed.data.role, permissions: cleanPerms },
    });

    return res.status(201).json({ id: insertRes.insertId, message: 'Administrator created.' });
  } catch (error) {
    console.error('Create admin error:', error);
    return res.status(500).json({ error: 'Unable to save administrator.' });
  }
});

adminRouter.put('/roles/admins/:id', requireSuperAdmin, async (req: AuthRequest, res) => {
  try {
    const targetId = Number(req.params.id);
    if (targetId === req.user!.id && req.body?.role !== 'SUPER_ADMIN') {
      return res.status(400).json({ error: 'You cannot demote your own Super Admin role.' });
    }
    const role = req.body?.role === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : req.body?.role === 'USER' ? 'USER' : 'ADMIN';
    const status = req.body?.status === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE';
    const allowedSet = new Set<string>(ALL_ADMIN_PERMISSIONS);
    const perms =
      role === 'SUPER_ADMIN'
        ? [...ALL_ADMIN_PERMISSIONS]
        : role === 'USER'
        ? []
        : (Array.isArray(req.body?.permissions) ? req.body.permissions : []).filter((p: string) =>
            allowedSet.has(p)
          );

    await db.execute(
      'UPDATE users SET role = ?, permissions_json = ?, status = ? WHERE id = ?',
      [role, JSON.stringify(perms), status, targetId]
    );
    if (status === 'SUSPENDED') {
      await db.execute('DELETE FROM sessions WHERE user_id = ?', [targetId]);
    }
    await recordAuditLog({
      admin: req.user!,
      actionType: 'ADMIN_PERMISSIONS_UPDATED',
      resourceType: 'USER',
      resourceId: targetId,
      metadata: { role, status, permissionsCount: perms.length },
    });
    return res.json({ message: 'Administrator role and permissions updated.' });
  } catch (error) {
    return res.status(500).json({ error: 'Unable to update administrator permissions.' });
  }
});

// ============================================================================
// K. AUDIT LOGS
// ============================================================================
adminRouter.get('/audit-logs', requireAdmin('audit.view'), async (req, res) => {
  try {
    const search = String(req.query.search || '').trim().toLowerCase();
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));
    const offset = (page - 1) * limit;

    const where = search
      ? 'WHERE LOWER(admin_email) LIKE ? OR LOWER(action_type) LIKE ? OR LOWER(resource_type) LIKE ?'
      : '';
    const params = search ? [`%${search}%`, `%${search}%`, `%${search}%`] : [];

    const countRow = await db.queryOne<{ total: number }>(
      `SELECT COUNT(*) as total FROM audit_logs ${where}`,
      params
    );
    const rows = await db.query<any>(
      `SELECT * FROM audit_logs ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    return res.json({
      items: rows.map((r) => ({
        id: Number(r.id),
        adminUserId: r.admin_user_id ? Number(r.admin_user_id) : null,
        adminEmail: r.admin_email,
        actionType: r.action_type,
        resourceType: r.resource_type,
        resourceId: r.resource_id,
        metadata: parseJsonSafe(r.metadata_json, null),
        createdAt: String(r.created_at),
      })),
      total: Number(countRow?.total || 0),
      page,
      limit,
    });
  } catch (error) {
    return res.status(500).json({ error: 'Unable to load audit logs.' });
  }
});
