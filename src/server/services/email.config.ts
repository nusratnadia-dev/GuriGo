import type {
  EmailEncryptionMethod,
  EmailGatewaySettingsDTO,
  EmailProvider,
} from '../../shared/types.ts';
import { db } from '../db/client.ts';
import { decryptSecret, encryptSecret } from './crypto.service.ts';
import { getVerificationPolicy } from './verification-policy.ts';

export interface DbEmailGatewayRow {
  id: number;
  provider: EmailProvider;
  is_enabled: number;
  smtp_host: string;
  smtp_port: number;
  smtp_username: string | null;
  smtp_password_encrypted: string | null;
  encryption_method: EmailEncryptionMethod;
  sender_email: string;
  sender_name: string;
  reply_to_email: string | null;
  verification_enabled: number;
  verification_code_expiry_minutes: number;
  resend_cooldown_seconds: number;
  max_verification_attempts: number;
  test_email_address: string | null;
  last_test_status: 'SUCCESS' | 'FAILED' | null;
  last_test_message: string | null;
  last_tested_at: string | Date | null;
  updated_by_email: string | null;
  created_at: string | Date;
  updated_at: string | Date;
}

export interface ResolvedSmtpTransportConfig {
  transport: 'smtp' | 'brevo_api';
  source: 'database' | 'env';
  provider: EmailProvider | 'ENV_SMTP';
  host: string;
  port: number;
  secure: boolean;
  requireTLS: boolean;
  username: string;
  password: string;
  senderEmail: string;
  senderName: string;
  replyToEmail: string | null;
}

export interface ProviderPreset {
  provider: EmailProvider;
  label: string;
  defaultHost: string;
  defaultPort: number;
  defaultEncryption: EmailEncryptionMethod;
}

export const EMAIL_PROVIDER_REGISTRY: Record<EmailProvider, ProviderPreset> = {
  GMAIL_SMTP: {
    provider: 'GMAIL_SMTP',
    label: 'Gmail SMTP (App Password)',
    defaultHost: 'smtp.gmail.com',
    defaultPort: 587,
    defaultEncryption: 'STARTTLS',
  },
  CUSTOM_SMTP: {
    provider: 'CUSTOM_SMTP',
    label: 'Custom SMTP Server',
    defaultHost: '',
    defaultPort: 587,
    defaultEncryption: 'STARTTLS',
  },
  SMTP_COMPATIBLE: {
    provider: 'SMTP_COMPATIBLE',
    label: 'Other SMTP-Compatible Provider',
    defaultHost: '',
    defaultPort: 587,
    defaultEncryption: 'STARTTLS',
  },
  BREVO_API: {
    provider: 'BREVO_API',
    label: 'Brevo HTTP API (v3)',
    defaultHost: 'api.brevo.com',
    defaultPort: 443,
    defaultEncryption: 'TLS_SSL',
  },
};

export function toSqlDateTime(date: Date = new Date()): string {
  return date.toISOString().slice(0, 19).replace('T', ' ');
}

export async function ensureEmailGatewayRow(): Promise<DbEmailGatewayRow> {
  let row = await db.queryOne<DbEmailGatewayRow>(
    'SELECT * FROM email_gateway_settings ORDER BY id ASC LIMIT 1'
  );
  if (!row) {
    await db.execute(
      `INSERT INTO email_gateway_settings (
        provider, is_enabled, smtp_host, smtp_port, encryption_method,
        sender_email, sender_name, verification_enabled,
        verification_code_expiry_minutes, resend_cooldown_seconds, max_verification_attempts
      ) VALUES ('GMAIL_SMTP', 0, 'smtp.gmail.com', 587, 'STARTTLS', 'noreply@ghurigo.local', 'GhuriGo', 0, 15, 60, 5)`
    );
    row = await db.queryOne<DbEmailGatewayRow>(
      'SELECT * FROM email_gateway_settings ORDER BY id ASC LIMIT 1'
    );
  }
  return row!;
}

export async function getEmailGatewaySettingsDTO(): Promise<EmailGatewaySettingsDTO> {
  const [row, policy] = await Promise.all([ensureEmailGatewayRow(), getVerificationPolicy()]);

  return {
    id: Number(row.id),
    provider: row.provider,
    isEnabled: Boolean(row.is_enabled),
    smtpHost: row.smtp_host,
    smtpPort: Number(row.smtp_port),
    smtpUsername: row.smtp_username || '',
    hasPassword: Boolean(row.smtp_password_encrypted),
    encryptionMethod: row.encryption_method,
    senderEmail: row.sender_email,
    senderName: row.sender_name,
    replyToEmail: row.reply_to_email || '',
    verificationEnabled: Boolean(row.verification_enabled),
    verificationCodeExpiryMinutes: Number(row.verification_code_expiry_minutes || 15),
    resendCooldownSeconds: Number(row.resend_cooldown_seconds || 60),
    maxVerificationAttempts: Number(row.max_verification_attempts || 5),
    testEmailAddress: row.test_email_address || '',
    lastTestStatus: row.last_test_status || null,
    lastTestMessage: row.last_test_message || null,
    lastTestedAt: row.last_tested_at ? String(row.last_tested_at) : null,
    updatedByEmail: row.updated_by_email || null,
    updatedAt: row.updated_at ? String(row.updated_at) : null,
    effectiveVerificationRequired: policy.emailVerificationRequired,
    environmentPolicy: {
      nodeEnv: process.env.NODE_ENV || 'development',
      envVerificationFlag: policy.envVerificationFlag,
      isProductionLocked: policy.isProduction,
      envOverridesDb: policy.envOverridesDb,
    },
  };
}

export interface UpdateEmailGatewayInput {
  provider: EmailProvider;
  isEnabled: boolean;
  smtpHost: string;
  smtpPort: number;
  smtpUsername: string;
  smtpPassword?: string;
  clearSavedPassword?: boolean;
  encryptionMethod: EmailEncryptionMethod;
  senderEmail: string;
  senderName: string;
  replyToEmail?: string;
  verificationEnabled: boolean;
  verificationCodeExpiryMinutes: number;
  resendCooldownSeconds: number;
  maxVerificationAttempts: number;
  testEmailAddress?: string;
}

export async function updateEmailGatewaySettings(
  input: UpdateEmailGatewayInput,
  adminEmail: string
): Promise<EmailGatewaySettingsDTO> {
  const existing = await ensureEmailGatewayRow();

  const normalizedHost =
    input.provider === 'BREVO_API'
      ? EMAIL_PROVIDER_REGISTRY.BREVO_API.defaultHost
      : input.provider === 'GMAIL_SMTP' && !input.smtpHost.trim()
      ? EMAIL_PROVIDER_REGISTRY.GMAIL_SMTP.defaultHost
      : input.smtpHost.trim();
  const normalizedPort =
    input.provider === 'BREVO_API'
      ? EMAIL_PROVIDER_REGISTRY.BREVO_API.defaultPort
      : Number(input.smtpPort || 587);
  const normalizedEncryption =
    input.provider === 'BREVO_API'
      ? EMAIL_PROVIDER_REGISTRY.BREVO_API.defaultEncryption
      : input.encryptionMethod;

  let nextEncryptedPassword = existing.smtp_password_encrypted;
  if (input.clearSavedPassword) {
    nextEncryptedPassword = null;
  } else if (input.smtpPassword && input.smtpPassword.trim().length > 0) {
    nextEncryptedPassword = encryptSecret(input.smtpPassword.trim());
  }

  await db.execute(
    `UPDATE email_gateway_settings SET
      provider = ?,
      is_enabled = ?,
      smtp_host = ?,
      smtp_port = ?,
      smtp_username = ?,
      smtp_password_encrypted = ?,
      encryption_method = ?,
      sender_email = ?,
      sender_name = ?,
      reply_to_email = ?,
      verification_enabled = ?,
      verification_code_expiry_minutes = ?,
      resend_cooldown_seconds = ?,
      max_verification_attempts = ?,
      test_email_address = ?,
      updated_by_email = ?
     WHERE id = ?`,
    [
      input.provider,
      input.isEnabled ? 1 : 0,
      normalizedHost,
      normalizedPort,
      input.smtpUsername.trim() || null,
      nextEncryptedPassword,
      input.encryptionMethod === normalizedEncryption ? input.encryptionMethod : normalizedEncryption,
      input.senderEmail.trim(),
      input.senderName.trim() || 'GhuriGo',
      input.replyToEmail?.trim() || null,
      input.verificationEnabled ? 1 : 0,
      input.verificationCodeExpiryMinutes,
      input.resendCooldownSeconds,
      input.maxVerificationAttempts,
      input.testEmailAddress?.trim() || null,
      adminEmail,
      existing.id,
    ]
  );

  return getEmailGatewaySettingsDTO();
}

export async function setEmailGatewayEnabled(
  enabled: boolean,
  adminEmail: string
): Promise<EmailGatewaySettingsDTO> {
  const existing = await ensureEmailGatewayRow();
  await db.execute(
    'UPDATE email_gateway_settings SET is_enabled = ?, updated_by_email = ? WHERE id = ?',
    [enabled ? 1 : 0, adminEmail, existing.id]
  );
  return getEmailGatewaySettingsDTO();
}

export async function recordEmailTestResult(params: {
  status: 'SUCCESS' | 'FAILED';
  message: string;
  recipient?: string;
}): Promise<void> {
  const existing = await ensureEmailGatewayRow();
  await db.execute(
    `UPDATE email_gateway_settings
     SET last_test_status = ?, last_test_message = ?, last_tested_at = ?, test_email_address = COALESCE(?, test_email_address)
     WHERE id = ?`,
    [
      params.status,
      params.message.slice(0, 490),
      toSqlDateTime(new Date()),
      params.recipient || null,
      existing.id,
    ]
  );
}

function parseSenderFromHeader(rawFrom: string | undefined): {
  senderEmail: string;
  senderName: string;
} {
  const fallback = { senderEmail: 'noreply@ghurigo.local', senderName: 'GhuriGo' };
  const trimmed = rawFrom?.trim();
  if (!trimmed) return fallback;

  const angleMatch = trimmed.match(/^(.*)<([^<>@\s]+@[^<>@\s]+)>$/);
  if (angleMatch) {
    const cleanName = angleMatch[1].replace(/["']/g, '').trim() || 'GhuriGo';
    return { senderName: cleanName, senderEmail: angleMatch[2].trim() };
  }
  if (trimmed.includes('@')) {
    return { senderName: 'GhuriGo', senderEmail: trimmed };
  }
  return fallback;
}

/**
 * Resolves active email transport configuration from DB first (when enabled and populated),
 * falling back to environment BREVO_API_KEY or SMTP_* only if DB gateway is not configured/enabled.
 * Pass requireDbGateway = true for admin test-email verification.
 */
export async function resolveActiveSmtpConfig(options?: {
  requireDbGateway?: boolean;
}): Promise<ResolvedSmtpTransportConfig | null> {
  const row = await ensureEmailGatewayRow();

  if (row.is_enabled || options?.requireDbGateway) {
    if (row.provider === 'BREVO_API') {
      if (row.smtp_password_encrypted && row.sender_email) {
        const apiKey = decryptSecret(row.smtp_password_encrypted);
        return {
          transport: 'brevo_api',
          source: 'database',
          provider: 'BREVO_API',
          host: 'api.brevo.com',
          port: 443,
          secure: true,
          requireTLS: false,
          username: row.smtp_username || 'brevo-api',
          password: apiKey,
          senderEmail: row.sender_email,
          senderName: row.sender_name || 'GhuriGo',
          replyToEmail: row.reply_to_email || null,
        };
      }
    } else if (row.smtp_host && row.smtp_username && row.smtp_password_encrypted) {
      const password = decryptSecret(row.smtp_password_encrypted);
      return {
        transport: 'smtp',
        source: 'database',
        provider: row.provider,
        host: row.smtp_host,
        port: Number(row.smtp_port || 587),
        secure: row.encryption_method === 'TLS_SSL' || Number(row.smtp_port) === 465,
        requireTLS: row.encryption_method === 'STARTTLS',
        username: row.smtp_username,
        password,
        senderEmail: row.sender_email,
        senderName: row.sender_name || 'GhuriGo',
        replyToEmail: row.reply_to_email || null,
      };
    }

    if (options?.requireDbGateway) {
      return null;
    }
  }

  // Fallback to environment Brevo API key if DB gateway is disabled/unconfigured
  if (!row.is_enabled && process.env.BREVO_API_KEY?.trim()) {
    const parsedFrom = parseSenderFromHeader(process.env.EMAIL_FROM);
    return {
      transport: 'brevo_api',
      source: 'env',
      provider: 'BREVO_API',
      host: 'api.brevo.com',
      port: 443,
      secure: true,
      requireTLS: false,
      username: 'brevo-api',
      password: process.env.BREVO_API_KEY.trim(),
      senderEmail: process.env.BREVO_SENDER_EMAIL?.trim() || parsedFrom.senderEmail,
      senderName: parsedFrom.senderName,
      replyToEmail: null,
    };
  }

  // Fallback to environment SMTP variables only if DB gateway is disabled/unconfigured
  if (!row.is_enabled && process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASSWORD) {
    const port = Number(process.env.SMTP_PORT || 587);
    const secure = process.env.SMTP_SECURE === 'true' || port === 465;
    return {
      transport: 'smtp',
      source: 'env',
      provider: 'ENV_SMTP',
      host: process.env.SMTP_HOST,
      port,
      secure,
      requireTLS: !secure,
      username: process.env.SMTP_USER,
      password: process.env.SMTP_PASSWORD,
      senderEmail: process.env.SMTP_USER,
      senderName: 'GhuriGo',
      replyToEmail: null,
    };
  }

  return null;
}
