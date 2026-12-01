import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import sharp from 'sharp';

// Force isolated temporary working directory + unreachable MySQL port so tests run cleanly on isolated SQLite
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ghurigo-test-'));
process.chdir(tmpRoot);
process.env.NODE_ENV = 'test';
process.env.MYSQL_HOST = '127.0.0.1';
process.env.MYSQL_PORT = '1'; // unreachable -> isolated SQLite in tmpRoot/data
process.env.EMAIL_VERIFICATION_ENABLED = 'false';
process.env.SSLCOMMERZ_STORE_ID = '';
process.env.SSLCOMMERZ_STORE_PASSWORD = '';
process.env.BKASH_APP_KEY = '';
process.env.NAGAD_MERCHANT_ID = '';

import { db } from '../db/client.ts';
import { seedDatabase } from '../db/seed.ts';
import { authRouter } from '../routes/auth.routes.ts';
import { paymentRouter } from '../routes/payment.routes.ts';
import { publicRouter } from '../routes/public.routes.ts';
import { userRouter } from '../routes/user.routes.ts';
import { MAX_AVATAR_BYTES, sanitizeAndProcessAvatar } from '../services/storage.service.ts';

async function runTests() {
  console.log('Running GhuriGo Avatar, Booking & Payment Security tests...');

  // 1. Image validation & EXIF stripping unit checks
  const validPng = await sharp({
    create: {
      width: 64,
      height: 64,
      channels: 4,
      background: { r: 6, g: 78, b: 59, alpha: 1 },
    },
  })
    .png()
    .toBuffer();

  const processed = await sanitizeAndProcessAvatar({
    buffer: validPng,
    originalName: 'profile.png',
    declaredMime: 'image/png',
  });
  assert.equal(processed.mime, 'image/png');
  assert.equal(processed.ext, '.png');
  assert.ok(processed.sizeBytes > 0);

  // Reject HTML disguised as PNG
  await assert.rejects(() =>
    sanitizeAndProcessAvatar({
      buffer: Buffer.from('<html><script>alert(1)</script></html>', 'utf8'),
      originalName: 'evil.png',
      declaredMime: 'image/png',
    })
  );

  // Reject SVG extension
  await assert.rejects(() =>
    sanitizeAndProcessAvatar({
      buffer: validPng,
      originalName: 'avatar.svg',
      declaredMime: 'image/svg+xml',
    })
  );

  // Reject oversized file
  await assert.rejects(() =>
    sanitizeAndProcessAvatar({
      buffer: Buffer.alloc(MAX_AVATAR_BYTES + 10),
      originalName: 'big.png',
      declaredMime: 'image/png',
    })
  );

  // 2. Boot isolated Express app + SQLite DB
  await db.init();
  await seedDatabase();

  const app = express();
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use('/api/auth', authRouter);
  app.use('/api/public', publicRouter);
  app.use('/api/user', userRouter);
  app.use('/api/payments', paymentRouter);

  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', () => resolve());
    server.once('error', (err) => reject(err));
  });
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    // Register User A
    const regUserRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Traveler One',
        email: 'traveler1@example.com',
        password: 'Password123',
        confirmPassword: 'Password123',
      }),
    });
    assert.equal(regUserRes.status, 201);
    const userAData = (await regUserRes.json()) as any;
    const userAToken = userAData.token as string;
    assert.equal(userAData.user.role, 'USER');
    assert.equal(userAData.user.avatarUrl, null);

    // Register User B (to verify IDOR protection)
    const regUserBRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Traveler Two',
        email: 'traveler2@example.com',
        password: 'Password123',
        confirmPassword: 'Password123',
      }),
    });
    assert.equal(regUserBRes.status, 201);
    const userBToken = ((await regUserBRes.json()) as any).token as string;

    // Claim Super Admin
    const claimAdminRes = await fetch(`${baseUrl}/api/auth/claim-super-admin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Platform Admin',
        email: 'admin@example.com',
        password: 'AdminPassword123',
      }),
    });
    assert.equal(claimAdminRes.status, 201);
    const adminToken = ((await claimAdminRes.json()) as any).token as string;

    // Admin must be blocked (403) from user-only avatar upload & delete
    const adminForm = new FormData();
    adminForm.append('avatar', new Blob([new Uint8Array(validPng)], { type: 'image/png' }), 'a.png');
    const adminUploadRes = await fetch(`${baseUrl}/api/auth/profile/avatar`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: adminForm,
    });
    assert.equal(adminUploadRes.status, 403);

    const adminDeleteRes = await fetch(`${baseUrl}/api/auth/profile/avatar`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(adminDeleteRes.status, 403);

    // User A uploads avatar
    const formA = new FormData();
    formA.append('avatar', new Blob([new Uint8Array(validPng)], { type: 'image/png' }), 'me.png');
    const uploadARes = await fetch(`${baseUrl}/api/auth/profile/avatar`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userAToken}` },
      body: formA,
    });
    assert.equal(uploadARes.status, 200);
    const uploadedA = (await uploadARes.json()) as any;
    const firstAvatarUrl = uploadedA.user.avatarUrl as string;
    assert.ok(firstAvatarUrl.startsWith('/api/public/avatars/'));

    // Fetch stored avatar over HTTP
    const imgFetchRes = await fetch(`${baseUrl}${firstAvatarUrl}`);
    assert.equal(imgFetchRes.status, 200);
    assert.equal(imgFetchRes.headers.get('content-type'), 'image/png');
    assert.equal(imgFetchRes.headers.get('x-content-type-options'), 'nosniff');

    // User A replaces avatar with JPEG and old key is cleaned up
    const validJpg = await sharp({
      create: { width: 80, height: 80, channels: 3, background: { r: 20, g: 90, b: 60 } },
    })
      .jpeg()
      .toBuffer();
    const formA2 = new FormData();
    formA2.append('avatar', new Blob([new Uint8Array(validJpg)], { type: 'image/jpeg' }), 'me2.jpg');
    const replaceRes = await fetch(`${baseUrl}/api/auth/profile/avatar`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userAToken}` },
      body: formA2,
    });
    assert.equal(replaceRes.status, 200);
    const secondAvatarUrl = ((await replaceRes.json()) as any).user.avatarUrl as string;
    assert.notEqual(secondAvatarUrl, firstAvatarUrl);

    const oldImgRes = await fetch(`${baseUrl}${firstAvatarUrl}`);
    assert.equal(oldImgRes.status, 404);
    const newImgRes = await fetch(`${baseUrl}${secondAvatarUrl}`);
    assert.equal(newImgRes.status, 200);

    // User A removes avatar
    const delRes = await fetch(`${baseUrl}/api/auth/profile/avatar`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${userAToken}` },
    });
    assert.equal(delRes.status, 200);
    assert.equal(((await delRes.json()) as any).user.avatarUrl, null);
    const deletedImgRes = await fetch(`${baseUrl}${secondAvatarUrl}`);
    assert.equal(deletedImgRes.status, 404);

    // 3. Trip -> Pending Booking -> Payment Gateway Unconfigured Guard (Never Fake Paid)
    const destRow = await db.queryOne<{ id: number }>(
      "SELECT id FROM destinations WHERE status = 'PUBLISHED' ORDER BY id ASC LIMIT 1"
    );
    assert.ok(destRow);
    const trRow = await db.queryOne<{ id: number; estimated_price: number }>(
      'SELECT id, estimated_price FROM transport_options WHERE destination_id = ? AND is_active = 1 LIMIT 1',
      [destRow.id]
    );
    const rmRow = await db.queryOne<{ id: number; hotel_id: number; price_per_night: number }>(
      `SELECT r.id, r.hotel_id, r.price_per_night
       FROM room_types r INNER JOIN hotels h ON h.id = r.hotel_id
       WHERE h.destination_id = ? AND r.is_active = 1 LIMIT 1`,
      [destRow.id]
    );
    assert.ok(trRow && rmRow);

    const depDate = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    const retDate = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);

    const createTripRes = await fetch(`${baseUrl}/api/user/trips`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userAToken}`,
      },
      body: JSON.stringify({
        sourceLocation: 'Dhaka',
        destinationId: destRow.id,
        departureDate: depDate,
        returnDate: retDate,
        tripType: 'ROUND_TRIP',
        travelers: 2,
        transportOptionId: trRow.id,
        hotelId: rmRow.hotel_id,
        roomTypeId: rmRow.id,
        numRooms: 1,
        status: 'SAVED',
      }),
    });
    assert.equal(createTripRes.status, 201);
    const tripData = ((await createTripRes.json()) as any).trip;

    const createBookingRes = await fetch(`${baseUrl}/api/payments/bookings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userAToken}`,
      },
      body: JSON.stringify({ tripId: tripData.id }),
    });
    assert.equal(createBookingRes.status, 201);
    const booking = ((await createBookingRes.json()) as any).booking;
    assert.equal(booking.status, 'PENDING_PAYMENT');
    assert.equal(booking.paymentStatus, 'PENDING');
    assert.equal(booking.totalCost, tripData.totalBudget);

    // User B cannot view User A's booking (IDOR blocked)
    const idorRes = await fetch(`${baseUrl}/api/payments/bookings/${booking.id}/status`, {
      headers: { Authorization: `Bearer ${userBToken}` },
    });
    assert.equal(idorRes.status, 404);

    // Payment initiation without credentials returns 503 (never simulates payment!)
    const initPayRes = await fetch(`${baseUrl}/api/payments/initiate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userAToken}`,
      },
      body: JSON.stringify({ bookingId: booking.id, paymentMethod: 'BKASH' }),
    });
    assert.equal(initPayRes.status, 503);
    const initPayBody = (await initPayRes.json()) as any;
    assert.equal(initPayBody.code, 'PAYMENT_GATEWAY_NOT_CONFIGURED');

    // Confirm booking was NOT falsely marked CONFIRMED
    const checkStatusRes = await fetch(`${baseUrl}/api/payments/bookings/${booking.id}/status`, {
      headers: { Authorization: `Bearer ${userAToken}` },
    });
    assert.equal(checkStatusRes.status, 200);
    const checked = ((await checkStatusRes.json()) as any).booking;
    assert.equal(checked.status, 'PENDING_PAYMENT');
    assert.equal(checked.paymentStatus, 'PENDING');

    console.log('All GhuriGo Avatar, Booking & Payment Security tests passed!');
  } finally {
    server.close();
  }
}

runTests().catch((err) => {
  console.error('Feature test failed:', err);
  process.exit(1);
});
