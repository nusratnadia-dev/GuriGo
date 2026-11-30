import crypto from 'crypto';

const CIPHER_ALGO = 'aes-256-gcm';
const PREFIX = 'v1';

/**
 * Resolves the 32-byte AES-256 key from EMAIL_CONFIG_ENCRYPTION_KEY.
 * Throws explicitly when missing so secrets are never encrypted with a hardcoded fallback.
 */
export function resolveEncryptionKey(): Buffer {
  const raw = process.env.EMAIL_CONFIG_ENCRYPTION_KEY?.trim();
  if (!raw || raw.length < 32) {
    throw new Error(
      'EMAIL_CONFIG_ENCRYPTION_KEY is missing or shorter than 32 characters. Configure a strong key in .env.'
    );
  }

  // If 64-char hex string, decode directly to 32 bytes
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, 'hex');
  }

  // Otherwise derive a deterministic 32-byte key via SHA-256
  return crypto.createHash('sha256').update(raw, 'utf8').digest();
}

/**
 * Encrypts a sensitive credential string using AES-256-GCM authenticated encryption.
 */
export function encryptSecret(plaintext: string): string {
  const key = resolveEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(CIPHER_ALGO, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${PREFIX}:${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString('base64')}`;
}

/**
 * Decrypts an AES-256-GCM payload produced by encryptSecret.
 */
export function decryptSecret(payload: string): string {
  const parts = payload.split(':');
  if (parts.length !== 4 || parts[0] !== PREFIX) {
    throw new Error('Encrypted credential format is invalid.');
  }

  const key = resolveEncryptionKey();
  const iv = Buffer.from(parts[1], 'base64');
  const authTag = Buffer.from(parts[2], 'base64');
  const ciphertext = Buffer.from(parts[3], 'base64');

  const decipher = crypto.createDecipheriv(CIPHER_ALGO, key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}
