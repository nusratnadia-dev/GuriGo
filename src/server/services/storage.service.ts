import crypto from 'crypto';
import path from 'path';
import sharp from 'sharp';
import { db } from '../db/client.ts';

export const MAX_AVATAR_BYTES = Math.min(
  10 * 1024 * 1024,
  Math.max(256 * 1024, Number(process.env.MAX_AVATAR_BYTES || 2 * 1024 * 1024))
);

const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

interface DetectedImage {
  mime: 'image/jpeg' | 'image/png' | 'image/webp';
  ext: '.jpg' | '.png' | '.webp';
  format: 'jpeg' | 'png' | 'webp';
}

export function detectImageSignature(buffer: Buffer): DetectedImage | null {
  if (!buffer || buffer.length < 12) return null;

  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: 'image/jpeg', ext: '.jpg', format: 'jpeg' };
  }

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
    return { mime: 'image/png', ext: '.png', format: 'png' };
  }

  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mime: 'image/webp', ext: '.webp', format: 'webp' };
  }

  return null;
}

export async function sanitizeAndProcessAvatar(params: {
  buffer: Buffer;
  originalName: string;
  declaredMime: string;
}): Promise<{ buffer: Buffer; mime: string; ext: string; sizeBytes: number }> {
  if (!params.buffer || params.buffer.length === 0) {
    throw new Error('Uploaded image file is empty.');
  }
  if (params.buffer.length > MAX_AVATAR_BYTES) {
    throw new Error(
      `Profile image exceeds the maximum allowed size of ${Math.round(MAX_AVATAR_BYTES / (1024 * 1024))} MB.`
    );
  }

  const ext = path.extname(params.originalName || '').toLowerCase();
  if (ext && !ALLOWED_EXTENSIONS.has(ext)) {
    throw new Error('Unsupported file extension. Only JPG, JPEG, PNG, and WebP images are allowed.');
  }

  if (params.declaredMime && !ALLOWED_MIMES.has(params.declaredMime.toLowerCase())) {
    throw new Error('Unsupported image MIME type. Only JPG, PNG, and WebP images are allowed.');
  }

  const detected = detectImageSignature(params.buffer);
  if (!detected) {
    throw new Error('Invalid image file signature. Only authentic JPG, PNG, or WebP images are permitted.');
  }

  let processedBuffer: Buffer;
  try {
    // Decode image safely, auto-orient from EXIF, resize, and re-encode without metadata (strips EXIF/GPS/polyglot tails)
    let pipeline = sharp(params.buffer, {
      limitInputPixels: 25_000_000,
      failOn: 'error',
    })
      .rotate()
      .resize(512, 512, { fit: 'cover', withoutEnlargement: true });

    if (detected.format === 'jpeg') {
      pipeline = pipeline.jpeg({ quality: 86, mozjpeg: true });
    } else if (detected.format === 'png') {
      pipeline = pipeline.png({ compressionLevel: 9 });
    } else {
      pipeline = pipeline.webp({ quality: 86 });
    }

    processedBuffer = await pipeline.toBuffer();
  } catch {
    throw new Error('Unable to decode image safely. Please upload a valid JPG, PNG, or WebP photo.');
  }

  if (processedBuffer.length > MAX_AVATAR_BYTES) {
    throw new Error('Processed profile image exceeds the maximum allowed size.');
  }

  return {
    buffer: processedBuffer,
    mime: detected.mime,
    ext: detected.ext,
    sizeBytes: processedBuffer.length,
  };
}

interface S3ObjectStorageConfig {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBaseUrl: string;
}

function getS3ObjectStorageConfig(): S3ObjectStorageConfig | null {
  const endpoint = process.env.OBJECT_STORAGE_ENDPOINT?.trim();
  const bucket = process.env.OBJECT_STORAGE_BUCKET?.trim();
  const accessKeyId = process.env.OBJECT_STORAGE_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.OBJECT_STORAGE_SECRET_ACCESS_KEY?.trim();
  const publicBaseUrl = process.env.OBJECT_STORAGE_PUBLIC_URL?.trim();
  const region = process.env.OBJECT_STORAGE_REGION?.trim() || 'auto';

  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey || !publicBaseUrl) {
    return null;
  }

  return {
    endpoint: endpoint.replace(/\/$/, ''),
    region,
    bucket,
    accessKeyId,
    secretAccessKey,
    publicBaseUrl: publicBaseUrl.replace(/\/$/, ''),
  };
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

async function signedS3Request(params: {
  cfg: S3ObjectStorageConfig;
  method: 'PUT' | 'DELETE';
  objectKey: string;
  body?: Buffer;
  contentType?: string;
}): Promise<Response> {
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const service = 's3';

  const endpointUrl = new URL(params.cfg.endpoint);
  const canonicalUri = `/${params.cfg.bucket}/${params.objectKey
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/')}`;
  const targetUrl = `${endpointUrl.origin}${canonicalUri}`;
  const payloadHash = sha256Hex(params.body || Buffer.alloc(0));

  const headers: Record<string, string> = {
    host: endpointUrl.host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  };
  if (params.contentType) {
    headers['content-type'] = params.contentType;
  }

  const sortedHeaderKeys = Object.keys(headers).sort();
  const canonicalHeaders = sortedHeaderKeys.map((k) => `${k}:${headers[k]}\n`).join('');
  const signedHeaders = sortedHeaderKeys.join(';');
  const canonicalRequest = [
    params.method,
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${params.cfg.region}/${service}/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${params.cfg.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, params.cfg.region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign, 'utf8').digest('hex');

  const authorization = `AWS4-HMAC-SHA256 Credential=${params.cfg.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  return fetch(targetUrl, {
    method: params.method,
    headers: {
      ...headers,
      Authorization: authorization,
      ...(params.method === 'PUT' ? { 'Cache-Control': 'public, max-age=31536000, immutable' } : {}),
    },
    body: params.body ? new Uint8Array(params.body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
}

export function getAvatarStorageMode(): 's3-object-storage' | 'database-persistent' {
  return getS3ObjectStorageConfig() ? 's3-object-storage' : 'database-persistent';
}

export async function saveUserAvatar(params: {
  userId: number;
  previousStorageKey: string | null;
  buffer: Buffer;
  mime: string;
  ext: string;
}): Promise<{ avatarUrl: string; storageKey: string }> {
  const randomSuffix = crypto.randomBytes(12).toString('hex');
  const storageKey = `avatar_${params.userId}_${Date.now()}_${randomSuffix}${params.ext}`;
  const s3Cfg = getS3ObjectStorageConfig();

  if (s3Cfg) {
    const objectKey = `avatars/${storageKey}`;
    const res = await signedS3Request({
      cfg: s3Cfg,
      method: 'PUT',
      objectKey,
      body: params.buffer,
      contentType: params.mime,
    });
    if (!res.ok) {
      throw new Error(`Object storage upload failed (HTTP ${res.status}).`);
    }

    if (params.previousStorageKey && params.previousStorageKey.startsWith('s3:')) {
      const oldKey = params.previousStorageKey.slice(3);
      await signedS3Request({
        cfg: s3Cfg,
        method: 'DELETE',
        objectKey: oldKey,
      }).catch(() => {});
    } else if (params.previousStorageKey) {
      await db.execute('DELETE FROM user_profile_images WHERE user_id = ?', [params.userId]).catch(() => {});
    }

    return {
      avatarUrl: `${s3Cfg.publicBaseUrl}/${objectKey}`,
      storageKey: `s3:${objectKey}`,
    };
  }

  // Built-in persistent database storage (survives page refresh, server restarts, and Railway redeploys)
  await db.transaction(async (tx) => {
    await tx.execute('DELETE FROM user_profile_images WHERE user_id = ?', [params.userId]);
    await tx.execute(
      `INSERT INTO user_profile_images (user_id, storage_key, mime_type, size_bytes, image_data)
       VALUES (?, ?, ?, ?, ?)`,
      [params.userId, storageKey, params.mime, params.buffer.length, params.buffer]
    );
  });

  if (params.previousStorageKey && params.previousStorageKey.startsWith('s3:')) {
    // Best-effort cleanup if switching from S3
    const s3 = getS3ObjectStorageConfig();
    if (s3) {
      await signedS3Request({
        cfg: s3,
        method: 'DELETE',
        objectKey: params.previousStorageKey.slice(3),
      }).catch(() => {});
    }
  }

  return {
    avatarUrl: `/api/public/avatars/${encodeURIComponent(storageKey)}`,
    storageKey,
  };
}

export async function deleteUserAvatarStorage(params: {
  userId: number;
  storageKey: string | null;
}): Promise<void> {
  if (params.storageKey && params.storageKey.startsWith('s3:')) {
    const s3Cfg = getS3ObjectStorageConfig();
    if (s3Cfg) {
      await signedS3Request({
        cfg: s3Cfg,
        method: 'DELETE',
        objectKey: params.storageKey.slice(3),
      }).catch(() => {});
    }
  }
  await db.execute('DELETE FROM user_profile_images WHERE user_id = ?', [params.userId]);
}

export async function getStoredAvatarByKey(storageKey: string): Promise<{
  mimeType: string;
  imageData: Buffer;
} | null> {
  if (!/^[a-zA-Z0-9._-]+$/.test(storageKey)) {
    return null;
  }
  const row = await db.queryOne<{ mime_type: string; image_data: Buffer | Uint8Array }>(
    'SELECT mime_type, image_data FROM user_profile_images WHERE storage_key = ? LIMIT 1',
    [storageKey]
  );
  if (!row || !row.image_data) return null;
  const buf = Buffer.isBuffer(row.image_data) ? row.image_data : Buffer.from(row.image_data);
  return { mimeType: row.mime_type, imageData: buf };
}
