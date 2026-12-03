import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import multer from 'multer';
import { Router, type NextFunction, type Response } from 'express';
import { z } from 'zod';
import { ALL_ADMIN_PERMISSIONS } from '../../shared/types.ts';
import { db } from '../db/client.ts';
import {
  checkRateLimit,
  clearSessionCookie,
  generateSecureToken,
  hashToken,
  parseSqlDateTime,
  requireAuth,
  setSessionCookie,
  toPublicUser,
  toSqlDateTime,
  type AuthRequest,
  type DbUserRow,
} from '../middleware/auth.ts';
import { sendTransactionalEmail } from '../services/email.service.ts';
import {
  buildPasswordResetEmailTemplate,
  buildVerificationEmailTemplate,
  buildWelcomeEmailTemplate,
} from '../services/email.templates.ts';
import { getVerificationPolicy } from '../services/verification-policy.ts';
import {
  deleteUserAvatarStorage,
  MAX_AVATAR_BYTES,
  sanitizeAndProcessAvatar,
  saveUserAvatar,
} from '../services/storage.service.ts';

export const authRouter = Router();

const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_AVATAR_BYTES },
});

function handleAvatarUploadMiddleware(req: AuthRequest, res: Response, next: NextFunction) {
  avatarUpload.single('avatar')(req, res, (err: any) => {
    if (!err) return next();
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        error: `Profile image must be smaller than ${Math.round(MAX_AVATAR_BYTES / (1024 * 1024))} MB.`,
      });
    }
    return res.status(400).json({ error: err?.message || 'Unable to process uploaded image.' });
  });
}

const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(120),
    email: z.string().trim().email('Please enter a valid email address.').max(191),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters.')
      .max(128)
      .regex(/[A-Za-z]/, 'Password must include a letter.')
      .regex(/[0-9]/, 'Password must include a number.'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

const claimSuperAdminSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(191),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
});

const profileSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(40).optional().nullable(),
  homeCity: z.string().trim().max(100).optional().nullable(),
  bio: z.string().trim().max(500).optional().nullable(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(128),
});

async function createSession(userId: number): Promise<string> {
  const rawToken = generateSecureToken(32);
  const tokenHash = hashToken(rawToken);
  const nowSql = toSqlDateTime(new Date());
  const expiresAt = toSqlDateTime(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000));
  await db.execute(
    'INSERT INTO sessions (user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?)',
    [userId, tokenHash, expiresAt, nowSql]
  );
  return rawToken;
}

function hashVerificationCode(userId: number, code: string): string {
  return hashToken(`${userId}:${code.trim()}`);
}

function timingSafeHexEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function issueVerificationToken(userId: number, email: string, fullName: string) {
  const policy = await getVerificationPolicy();
  await db.execute('DELETE FROM verification_tokens WHERE user_id = ?', [userId]);

  const rawToken = generateSecureToken(32);
  const tokenHash = hashToken(rawToken);
  const verificationCode = String(crypto.randomInt(100000, 1000000));
  const codeHash = hashVerificationCode(userId, verificationCode);
  const nowSql = toSqlDateTime(new Date());
  const expiresAt = toSqlDateTime(new Date(Date.now() + policy.codeExpiryMinutes * 60 * 1000));

  await db.execute(
    'INSERT INTO verification_tokens (user_id, token_hash, code_hash, attempts, max_attempts, expires_at, created_at) VALUES (?, ?, ?, 0, ?, ?, ?)',
    [userId, tokenHash, codeHash, policy.maxAttempts, expiresAt, nowSql]
  );

  const baseUrl = process.env.APP_URL || process.env.FRONTEND_URL || 'http://localhost:3000';
  const verifyLink = `${baseUrl.replace(/\/$/, '')}/verify-email?token=${encodeURIComponent(rawToken)}`;
  const tpl = buildVerificationEmailTemplate({
    appName: 'GhuriGo',
    fullName,
    code: verificationCode,
    verifyLink,
    expiresMinutes: policy.codeExpiryMinutes,
  });

  const delivery = await sendTransactionalEmail({
    to: email,
    subject: tpl.subject,
    text: tpl.text,
    html: tpl.html,
  });

  return { delivery };
}

authRouter.get('/policy', async (_req, res) => {
  try {
    const policy = await getVerificationPolicy();
    return res.json({
      emailVerificationRequired: policy.emailVerificationRequired,
      isProduction: policy.isProduction,
      resendCooldownSeconds: policy.resendCooldownSeconds,
      codeExpiryMinutes: policy.codeExpiryMinutes,
    });
  } catch (error) {
    console.error('Auth policy error:', error);
    return res.status(500).json({ error: 'Unable to resolve verification policy.' });
  }
});

// Check if initial Super Admin needs one-time first-run claim
authRouter.get('/bootstrap-status', async (_req, res) => {
  try {
    const row = await db.queryOne<{ c: number }>(
      "SELECT COUNT(*) as c FROM users WHERE role = 'SUPER_ADMIN'"
    );
    return res.json({
      hasSuperAdmin: Boolean(row && Number(row.c) > 0),
    });
  } catch (error) {
    console.error('Bootstrap status error:', error);
    return res.status(500).json({ error: 'Unable to check bootstrap status.' });
  }
});

// One-time secure Super Admin claim when no SUPER_ADMIN exists yet
authRouter.post('/claim-super-admin', async (req, res) => {
  try {
    const parsed = claimSuperAdminSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid input.' });
    }

    const existingSuper = await db.queryOne<{ c: number }>(
      "SELECT COUNT(*) as c FROM users WHERE role = 'SUPER_ADMIN'"
    );
    if (existingSuper && Number(existingSuper.c) > 0) {
      return res.status(403).json({
        error: 'A Super Admin account has already been configured. Please sign in normally.',
      });
    }

    const email = parsed.data.email.toLowerCase();
    const existingEmail = await db.queryOne<{ id: number }>(
      'SELECT id FROM users WHERE email = ?',
      [email]
    );
    if (existingEmail) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    const result = await db.execute(
      `INSERT INTO users (full_name, email, password_hash, role, permissions_json, email_verified, status)
       VALUES (?, ?, ?, 'SUPER_ADMIN', ?, 1, 'ACTIVE')`,
      [parsed.data.fullName, email, passwordHash, JSON.stringify([...ALL_ADMIN_PERMISSIONS])]
    );

    const created = await db.queryOne<DbUserRow>('SELECT * FROM users WHERE id = ?', [
      result.insertId,
    ]);
    const token = await createSession(result.insertId);
    setSessionCookie(req, res, token);
    return res.status(201).json({
      token,
      user: toPublicUser(created!),
      message: 'Initial Super Admin account created and locked.',
    });
  } catch (error) {
    console.error('Claim super admin error:', error);
    return res.status(500).json({ error: 'Failed to create Super Admin account.' });
  }
});

authRouter.post('/register', async (req, res) => {
  try {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`reg:${ip}`, 15, 15 * 60 * 1000)) {
      return res.status(429).json({ error: 'Too many registration attempts. Please try again later.' });
    }

    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration details.' });
    }

    const email = parsed.data.email.toLowerCase();
    const existing = await db.queryOne<{ id: number }>('SELECT id FROM users WHERE email = ?', [email]);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email address is already registered.' });
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    const insertRes = await db.execute(
      `INSERT INTO users (full_name, email, password_hash, role, permissions_json, email_verified, status)
       VALUES (?, ?, ?, 'USER', '[]', 0, 'ACTIVE')`,
      [parsed.data.fullName, email, passwordHash]
    );

    const policy = await getVerificationPolicy();
    const created = await db.queryOne<DbUserRow>('SELECT * FROM users WHERE id = ?', [insertRes.insertId]);
    const token = await createSession(insertRes.insertId);
    setSessionCookie(req, res, token);

    if (!policy.emailVerificationRequired) {
      return res.status(201).json({
        token,
        user: toPublicUser(created!),
        emailVerificationRequired: false,
      });
    }

    const verification = await issueVerificationToken(insertRes.insertId, email, parsed.data.fullName);

    return res.status(201).json({
      token,
      user: toPublicUser(created!),
      emailVerificationRequired: true,
      emailDelivery: verification.delivery,
    });
  } catch (error) {
    console.error('Register error:', error);
    return res.status(500).json({ error: 'Registration failed. Please try again.' });
  }
});

authRouter.post('/verify-email', async (req, res) => {
  try {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`verify:${ip}`, 20, 15 * 60 * 1000)) {
      return res.status(429).json({ error: 'Too many verification attempts. Please try again later.' });
    }

    const rawToken = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    const rawCode = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    const emailInput = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';

    if (!rawToken && (!rawCode || !emailInput)) {
      return res.status(400).json({
        error: 'Provide either a verification token or your email address with the 6-digit code.',
      });
    }

    let record: {
      id: number;
      user_id: number;
      token_hash: string;
      code_hash: string | null;
      attempts: number;
      max_attempts: number;
      expires_at: string | Date;
      used_at: string | Date | null;
    } | null = null;

    if (rawToken) {
      const tokenHash = hashToken(rawToken);
      record = await db.queryOne(
        'SELECT id, user_id, token_hash, code_hash, attempts, max_attempts, expires_at, used_at FROM verification_tokens WHERE token_hash = ?',
        [tokenHash]
      );
      if (!record) {
        return res.status(400).json({ error: 'Invalid verification token.', code: 'INVALID_TOKEN' });
      }
    } else {
      if (!/^\d{6}$/.test(rawCode)) {
        return res.status(400).json({ error: 'Verification code must be a 6-digit number.', code: 'INVALID_CODE' });
      }
      const userRow = await db.queryOne<DbUserRow>('SELECT * FROM users WHERE email = ?', [emailInput]);
      if (!userRow) {
        return res.status(400).json({ error: 'Invalid or expired verification code.', code: 'INVALID_CODE' });
      }
      if (userRow.email_verified) {
        return res.status(400).json({ error: 'This email address is already verified.' });
      }
      record = await db.queryOne(
        'SELECT id, user_id, token_hash, code_hash, attempts, max_attempts, expires_at, used_at FROM verification_tokens WHERE user_id = ? ORDER BY created_at DESC LIMIT 1',
        [userRow.id]
      );
      if (!record) {
        return res.status(400).json({ error: 'Invalid or expired verification code.', code: 'INVALID_CODE' });
      }
    }

    if (record.used_at) {
      return res.status(400).json({ error: 'This verification code has already been used.', code: 'USED_TOKEN' });
    }
    if (parseSqlDateTime(record.expires_at) <= Date.now()) {
      return res.status(400).json({ error: 'This verification code has expired. Please request a new one.', code: 'EXPIRED_TOKEN' });
    }
    if (Number(record.attempts) >= Number(record.max_attempts || 5)) {
      return res.status(429).json({
        error: 'Maximum verification attempts exceeded. Please request a new verification code.',
        code: 'MAX_ATTEMPTS',
      });
    }

    if (!rawToken) {
      const candidateHash = hashVerificationCode(record.user_id, rawCode);
      if (!record.code_hash || !timingSafeHexEqual(candidateHash, record.code_hash)) {
        const nextAttempts = Number(record.attempts) + 1;
        await db.execute('UPDATE verification_tokens SET attempts = ? WHERE id = ?', [
          nextAttempts,
          record.id,
        ]);
        const remaining = Math.max(0, Number(record.max_attempts || 5) - nextAttempts);
        return res.status(400).json({
          error:
            remaining > 0
              ? `Incorrect verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
              : 'Incorrect verification code. Maximum attempts reached; please request a new code.',
          code: 'INVALID_CODE',
        });
      }
    }

    await db.transaction(async (tx) => {
      await tx.execute('UPDATE users SET email_verified = 1 WHERE id = ?', [record!.user_id]);
      await tx.execute('UPDATE verification_tokens SET used_at = ? WHERE id = ?', [
        toSqlDateTime(new Date()),
        record!.id,
      ]);
    });

    const user = await db.queryOne<DbUserRow>('SELECT * FROM users WHERE id = ?', [record.user_id]);
    if (user) {
      const baseUrl = process.env.APP_URL || process.env.FRONTEND_URL || 'http://localhost:3000';
      const welcome = buildWelcomeEmailTemplate({
        appName: 'GhuriGo',
        fullName: user.full_name,
        loginUrl: `${baseUrl.replace(/\/$/, '')}/dashboard`,
      });
      await sendTransactionalEmail({
        to: user.email,
        subject: welcome.subject,
        text: welcome.text,
        html: welcome.html,
      }).catch(() => {});
    }

    return res.json({
      verified: true,
      user: user ? toPublicUser(user) : null,
      message: 'Your email address has been verified. You can now plan and save trips.',
    });
  } catch (error) {
    console.error('Verify email error:', error);
    return res.status(500).json({ error: 'Verification failed. Please try again.' });
  }
});

authRouter.post('/resend-verification', async (req, res) => {
  try {
    const policy = await getVerificationPolicy();
    if (!policy.emailVerificationRequired) {
      return res.status(400).json({
        error: 'Email verification is currently disabled in this environment.',
      });
    }

    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!email) {
      return res.status(400).json({ error: 'Email address is required.' });
    }
    if (!checkRateLimit(`resend:${email}`, 3, 5 * 60 * 1000)) {
      return res.status(429).json({
        error: 'Verification email recently requested. Please wait a few minutes before retrying.',
      });
    }

    const genericSuccessMessage =
      'If an unverified account exists for that email address, a new verification code has been sent.';

    const user = await db.queryOne<DbUserRow>('SELECT * FROM users WHERE email = ?', [email]);
    if (!user || user.email_verified) {
      return res.json({ message: genericSuccessMessage });
    }

    const latestToken = await db.queryOne<{ created_at: string | Date }>(
      'SELECT created_at FROM verification_tokens WHERE user_id = ? ORDER BY created_at DESC LIMIT 1',
      [user.id]
    );
    if (latestToken) {
      const elapsedSec = (Date.now() - parseSqlDateTime(latestToken.created_at)) / 1000;
      if (elapsedSec >= 0 && elapsedSec < policy.resendCooldownSeconds) {
        const waitSec = Math.ceil(policy.resendCooldownSeconds - elapsedSec);
        return res.status(429).json({
          error: `Please wait ${waitSec} seconds before requesting a new verification code.`,
        });
      }
    }

    const verification = await issueVerificationToken(user.id, user.email, user.full_name);
    if (!verification.delivery.delivered) {
      return res.status(503).json({
        error: verification.delivery.message,
        emailDelivery: verification.delivery,
      });
    }

    return res.json({
      message: genericSuccessMessage,
      emailDelivery: verification.delivery,
    });
  } catch (error) {
    console.error('Resend verification error:', error);
    return res.status(500).json({ error: 'Could not resend verification email.' });
  }
});

authRouter.post('/login', async (req, res) => {
  try {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`login:${ip}`, 25, 15 * 60 * 1000)) {
      return res.status(429).json({ error: 'Too many login attempts. Please wait and try again.' });
    }

    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Please provide a valid email and password.' });
    }

    const email = parsed.data.email.toLowerCase();
    const user = await db.queryOne<DbUserRow>('SELECT * FROM users WHERE email = ?', [email]);
    if (!user) {
      return res.status(401).json({ error: 'Invalid email address or password.' });
    }

    const valid = await bcrypt.compare(parsed.data.password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email address or password.' });
    }
    if (user.status === 'SUSPENDED') {
      return res.status(403).json({ error: 'This account is suspended. Contact an administrator.' });
    }

    const [token, policy] = await Promise.all([createSession(user.id), getVerificationPolicy()]);
    setSessionCookie(req, res, token);
    return res.json({
      token,
      user: toPublicUser(user),
      emailVerificationRequired: policy.emailVerificationRequired,
    });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ error: 'Login failed. Please try again.' });
  }
});

authRouter.post('/logout', async (req: AuthRequest, res) => {
  try {
    const authHeader = req.headers.authorization;
    let rawToken = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!rawToken && req.headers.cookie) {
      const match = req.headers.cookie.match(/(?:^|;\s*)ghurigo_session=([^;]+)/);
      if (match) rawToken = decodeURIComponent(match[1]);
    }
    if (rawToken) {
      await db.execute('DELETE FROM sessions WHERE token_hash = ?', [hashToken(rawToken)]);
    }
    clearSessionCookie(req, res);
    return res.json({ success: true });
  } catch (error) {
    console.error('Logout error:', error);
    clearSessionCookie(req, res);
    return res.status(500).json({ error: 'Logout failed.' });
  }
});

authRouter.get('/me', requireAuth, async (req: AuthRequest, res) => {
  const policy = await getVerificationPolicy();
  return res.json({
    user: req.user,
    emailVerificationRequired: policy.emailVerificationRequired,
  });
});

authRouter.patch('/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = profileSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile data.' });
    }
    await db.execute(
      'UPDATE users SET full_name = ?, phone = ?, home_city = ?, bio = ? WHERE id = ?',
      [
        parsed.data.fullName,
        parsed.data.phone || null,
        parsed.data.homeCity || null,
        parsed.data.bio || null,
        req.user!.id,
      ]
    );
    const updated = await db.queryOne<DbUserRow>('SELECT * FROM users WHERE id = ?', [req.user!.id]);
    return res.json({ user: toPublicUser(updated!), message: 'Profile updated.' });
  } catch (error) {
    console.error('Profile update error:', error);
    return res.status(500).json({ error: 'Failed to update profile.' });
  }
});

// User-only Profile Avatar Upload / Replace (strictly forbidden for ADMIN / SUPER_ADMIN)
authRouter.post(
  '/profile/avatar',
  requireAuth,
  (req: AuthRequest, res: Response, next: NextFunction) => {
    if (req.user?.role !== 'USER') {
      return res.status(403).json({
        error: 'Profile picture upload is restricted to normal registered traveler accounts.',
      });
    }
    return next();
  },
  handleAvatarUploadMiddleware,
  async (req: AuthRequest, res: Response) => {
    try {
      const file = req.file;
      if (!file) {
        return res.status(400).json({ error: 'Please select a JPG, PNG, or WebP image file.' });
      }

      const processed = await sanitizeAndProcessAvatar({
        buffer: file.buffer,
        originalName: file.originalname,
        declaredMime: file.mimetype,
      });

      const currentRow = await db.queryOne<DbUserRow>('SELECT * FROM users WHERE id = ?', [
        req.user!.id,
      ]);
      if (!currentRow) {
        return res.status(404).json({ error: 'User account not found.' });
      }

      const stored = await saveUserAvatar({
        userId: req.user!.id,
        previousStorageKey: currentRow.avatar_storage_key ?? null,
        buffer: processed.buffer,
        mime: processed.mime,
        ext: processed.ext,
      });

      await db.execute(
        'UPDATE users SET avatar_url = ?, avatar_storage_key = ? WHERE id = ?',
        [stored.avatarUrl, stored.storageKey, req.user!.id]
      );

      const updated = await db.queryOne<DbUserRow>('SELECT * FROM users WHERE id = ?', [req.user!.id]);
      return res.json({
        user: toPublicUser(updated!),
        message: 'Profile picture updated successfully.',
      });
    } catch (error: any) {
      return res.status(400).json({ error: error?.message || 'Unable to upload profile picture.' });
    }
  }
);

// User-only Profile Avatar Removal
authRouter.delete('/profile/avatar', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (req.user?.role !== 'USER') {
      return res.status(403).json({
        error: 'Profile picture management is restricted to normal registered traveler accounts.',
      });
    }

    const currentRow = await db.queryOne<DbUserRow>('SELECT * FROM users WHERE id = ?', [
      req.user!.id,
    ]);
    if (!currentRow) {
      return res.status(404).json({ error: 'User account not found.' });
    }

    await deleteUserAvatarStorage({
      userId: req.user!.id,
      storageKey: currentRow.avatar_storage_key ?? null,
    });

    await db.execute('UPDATE users SET avatar_url = NULL, avatar_storage_key = NULL WHERE id = ?', [
      req.user!.id,
    ]);

    const updated = await db.queryOne<DbUserRow>('SELECT * FROM users WHERE id = ?', [req.user!.id]);
    return res.json({
      user: toPublicUser(updated!),
      message: 'Profile picture removed.',
    });
  } catch (error) {
    console.error('Remove profile avatar error:', error);
    return res.status(500).json({ error: 'Unable to remove profile picture.' });
  }
});

authRouter.post('/change-password', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }
    const user = await db.queryOne<DbUserRow>('SELECT * FROM users WHERE id = ?', [req.user!.id]);
    if (!user) return res.status(404).json({ error: 'User not found.' });

    const valid = await bcrypt.compare(parsed.data.currentPassword, user.password_hash);
    if (!valid) {
      return res.status(400).json({ error: 'Current password is incorrect.' });
    }

    const nextHash = await bcrypt.hash(parsed.data.newPassword, 10);
    await db.execute('UPDATE users SET password_hash = ? WHERE id = ?', [nextHash, user.id]);
    return res.json({ message: 'Password updated successfully.' });
  } catch (error) {
    console.error('Change password error:', error);
    return res.status(500).json({ error: 'Failed to update password.' });
  }
});

authRouter.post('/forgot-password', async (req, res) => {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!email) {
      return res.status(400).json({ error: 'Email address is required.' });
    }
    if (!checkRateLimit(`forgot:${email}`, 5, 15 * 60 * 1000)) {
      return res.status(429).json({ error: 'Too many reset requests. Please try again later.' });
    }

    const genericMessage =
      'If an account exists for that email address, password reset instructions have been sent.';
    const user = await db.queryOne<DbUserRow>('SELECT * FROM users WHERE email = ?', [email]);
    if (!user) {
      return res.json({ message: genericMessage });
    }

    await db.execute('DELETE FROM password_reset_tokens WHERE user_id = ?', [user.id]);
    const rawToken = generateSecureToken(32);
    const tokenHash = hashToken(rawToken);
    const nowSql = toSqlDateTime(new Date());
    const expiresAt = toSqlDateTime(new Date(Date.now() + 60 * 60 * 1000));
    await db.execute(
      'INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?)',
      [user.id, tokenHash, expiresAt, nowSql]
    );

    const baseUrl = process.env.APP_URL || process.env.FRONTEND_URL || 'http://localhost:3000';
    const resetLink = `${baseUrl.replace(/\/$/, '')}/reset-password?token=${encodeURIComponent(rawToken)}`;
    const resetTpl = buildPasswordResetEmailTemplate({
      appName: 'GhuriGo',
      fullName: user.full_name,
      resetLink,
      expiresMinutes: 60,
    });

    await sendTransactionalEmail({
      to: user.email,
      subject: resetTpl.subject,
      text: resetTpl.text,
      html: resetTpl.html,
    });

    return res.json({
      message: genericMessage,
    });
  } catch (error) {
    console.error('Forgot password error:', error);
    return res.status(500).json({ error: 'Could not process password reset request.' });
  }
});

authRouter.post('/reset-password', async (req, res) => {
  try {
    const rawToken = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (!rawToken || newPassword.length < 8) {
      return res.status(400).json({ error: 'A valid reset token and a password of at least 8 characters are required.' });
    }

    const tokenHash = hashToken(rawToken);
    const record = await db.queryOne<{
      id: number;
      user_id: number;
      expires_at: string | Date;
      used_at: string | Date | null;
    }>('SELECT id, user_id, expires_at, used_at FROM password_reset_tokens WHERE token_hash = ?', [
      tokenHash,
    ]);

    if (!record || record.used_at || parseSqlDateTime(record.expires_at) <= Date.now()) {
      return res.status(400).json({ error: 'This password reset link is invalid or has expired.' });
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await db.transaction(async (tx) => {
      await tx.execute('UPDATE users SET password_hash = ? WHERE id = ?', [passwordHash, record.user_id]);
      await tx.execute('UPDATE password_reset_tokens SET used_at = ? WHERE id = ?', [
        toSqlDateTime(new Date()),
        record.id,
      ]);
      // Revoke existing sessions on password reset
      await tx.execute('DELETE FROM sessions WHERE user_id = ?', [record.user_id]);
    });

    return res.json({ message: 'Your password has been reset. Please sign in with your new password.' });
  } catch (error) {
    console.error('Reset password error:', error);
    return res.status(500).json({ error: 'Failed to reset password.' });
  }
});
