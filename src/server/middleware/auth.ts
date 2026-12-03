import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import {
  ALL_ADMIN_PERMISSIONS,
  type AdminPermission,
  type PublicUser,
  type UserRole,
  type UserStatus,
} from '../../shared/types.ts';
import { db } from '../db/client.ts';
import { getVerificationPolicy } from '../services/verification-policy.ts';

export function toSqlDateTime(date: Date = new Date()): string {
  return date.toISOString().slice(0, 19).replace('T', ' ');
}

export function parseSqlDateTime(value: string | Date | null | undefined): number {
  if (!value) return 0;
  if (value instanceof Date) return value.getTime();
  const str = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(str)) {
    return new Date(`${str.replace(' ', 'T')}Z`).getTime();
  }
  return new Date(str).getTime();
}

export interface DbUserRow {
  id: number;
  full_name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  permissions_json: string;
  email_verified: number;
  status: UserStatus;
  phone: string | null;
  home_city: string | null;
  bio: string | null;
  avatar_url?: string | null;
  avatar_storage_key?: string | null;
  created_at: string;
}

export interface AuthRequest extends Request {
  user?: PublicUser;
  sessionTokenHash?: string;
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateSecureToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

export function parsePermissions(jsonStr: string | null | undefined, role: UserRole): AdminPermission[] {
  if (role === 'SUPER_ADMIN') {
    return [...ALL_ADMIN_PERMISSIONS];
  }
  if (!jsonStr) return [];
  try {
    const parsed = JSON.parse(jsonStr);
    if (!Array.isArray(parsed)) return [];
    const allowed = new Set<string>(ALL_ADMIN_PERMISSIONS);
    return parsed.filter((p): p is AdminPermission => typeof p === 'string' && allowed.has(p));
  } catch {
    return [];
  }
}

export function toPublicUser(row: DbUserRow): PublicUser {
  return {
    id: Number(row.id),
    fullName: row.full_name,
    email: row.email,
    role: row.role,
    permissions: parsePermissions(row.permissions_json, row.role),
    emailVerified: Boolean(row.email_verified),
    status: row.status,
    phone: row.phone ?? null,
    homeCity: row.home_city ?? null,
    bio: row.bio ?? null,
    avatarUrl: row.avatar_url ?? null,
    createdAt: String(row.created_at),
  };
}

// Lightweight in-memory rate limiter for auth & email endpoints
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= maxRequests) {
    return false;
  }
  bucket.count += 1;
  return true;
}

export const SESSION_COOKIE_NAME = 'ghurigo_session';
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const proto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return proto.split(',')[0]?.trim() === 'https';
}

export function setSessionCookie(req: Request, res: Response, rawToken: string): void {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${SESSION_TTL_SECONDS}`,
  ];
  if (isHttpsRequest(req)) {
    parts.push('Secure');
  }
  res.append('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(req: Request, res: Response): void {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (isHttpsRequest(req)) {
    parts.push('Secure');
  }
  res.append('Set-Cookie', parts.join('; '));
}

export async function attachOptionalUser(req: AuthRequest): Promise<void> {
  let rawToken = '';
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    rawToken = authHeader.slice(7).trim();
  }
  if (!rawToken) {
    const cookies = parseCookieHeader(req.headers.cookie);
    rawToken = (cookies[SESSION_COOKIE_NAME] || '').trim();
  }
  if (!rawToken || rawToken.length < 16) return;

  const tokenHash = hashToken(rawToken);
  const row = await db.queryOne<DbUserRow & { expires_at: string }>(
    `SELECT u.*, s.expires_at
     FROM sessions s
     INNER JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ?`,
    [tokenHash]
  );

  if (!row) return;
  if (parseSqlDateTime(row.expires_at) <= Date.now()) {
    await db.execute('DELETE FROM sessions WHERE token_hash = ?', [tokenHash]);
    return;
  }
  if (row.status === 'SUSPENDED') return;

  req.user = toPublicUser(row);
  req.sessionTokenHash = tokenHash;
}

export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    await attachOptionalUser(req);
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required. Please sign in.' });
    }
    if (req.user.status === 'SUSPENDED') {
      return res.status(403).json({ error: 'Your account has been suspended. Please contact support.' });
    }
    return next();
  } catch (error) {
    console.error('Auth middleware error:', error);
    return res.status(500).json({ error: 'Authentication check failed.' });
  }
}

export async function requireVerified(req: AuthRequest, res: Response, next: NextFunction) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  try {
    const policy = await getVerificationPolicy();
    if (!policy.emailVerificationRequired) {
      return next();
    }
  } catch (err) {
    console.error('Verification policy lookup failed:', err);
    return res.status(500).json({ error: 'Unable to verify account verification policy.' });
  }
  if (!req.user.emailVerified) {
    return res.status(403).json({
      error: 'Please verify your email address before accessing protected travel planning features.',
      code: 'EMAIL_NOT_VERIFIED',
    });
  }
  return next();
}

export function requireAdmin(permission?: AdminPermission) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (req.user.role === 'SUPER_ADMIN') {
      return next();
    }
    if (req.user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Administrator privileges are required.' });
    }
    if (permission && !req.user.permissions.includes(permission)) {
      return res.status(403).json({
        error: `Missing required permission (${permission}). Contact the Super Admin.`,
      });
    }
    return next();
  };
}

export function requireSuperAdmin(req: AuthRequest, res: Response, next: NextFunction) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (req.user.role !== 'SUPER_ADMIN') {
    return res.status(403).json({ error: 'Super Admin privileges are strictly required for this operation.' });
  }
  return next();
}

export async function recordAuditLog(params: {
  admin: PublicUser;
  actionType: string;
  resourceType: string;
  resourceId?: string | number | null;
  metadata?: Record<string, any>;
}): Promise<void> {
  try {
    await db.execute(
      `INSERT INTO audit_logs (admin_user_id, admin_email, action_type, resource_type, resource_id, metadata_json)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        params.admin.id,
        params.admin.email,
        params.actionType,
        params.resourceType,
        params.resourceId != null ? String(params.resourceId) : null,
        params.metadata ? JSON.stringify(params.metadata) : null,
      ]
    );
  } catch (err) {
    console.error('Audit log insert failed:', err);
  }
}

export function isSafeUrl(url: string | null | undefined): boolean {
  if (!url) return true;
  const trimmed = url.trim();
  if (trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
