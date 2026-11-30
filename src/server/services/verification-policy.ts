import { db } from '../db/client.ts';

export function isProductionMode(): boolean {
  return process.env.NODE_ENV === 'production';
}

/**
 * Resolves the authoritative verification requirement.
 * - Production ALWAYS enforces email verification and cannot be bypassed via DB settings.
 * - Non-production respects EMAIL_VERIFICATION_ENABLED ('true' or 'false') first,
 *   falling back to the admin gateway verification toggle only if the env flag is unset.
 */
export async function getVerificationPolicy(): Promise<{
  emailVerificationRequired: boolean;
  isProduction: boolean;
  envVerificationFlag: string | null;
  envOverridesDb: boolean;
  resendCooldownSeconds: number;
  codeExpiryMinutes: number;
  maxAttempts: number;
}> {
  const isProd = isProductionMode();
  const rawEnvFlag = process.env.EMAIL_VERIFICATION_ENABLED?.trim().toLowerCase() ?? null;

  const row = await db
    .queryOne<{
      verification_enabled: number;
      verification_code_expiry_minutes: number;
      resend_cooldown_seconds: number;
      max_verification_attempts: number;
    }>(
      'SELECT verification_enabled, verification_code_expiry_minutes, resend_cooldown_seconds, max_verification_attempts FROM email_gateway_settings ORDER BY id ASC LIMIT 1'
    )
    .catch(() => null);

  let required: boolean;
  let envOverridesDb = false;

  if (isProd) {
    required = true;
    envOverridesDb = true;
  } else if (rawEnvFlag === 'false' || rawEnvFlag === '0') {
    required = false;
    envOverridesDb = true;
  } else if (rawEnvFlag === 'true' || rawEnvFlag === '1') {
    required = true;
    envOverridesDb = true;
  } else {
    required = Boolean(row?.verification_enabled);
  }

  return {
    emailVerificationRequired: required,
    isProduction: isProd,
    envVerificationFlag: rawEnvFlag,
    envOverridesDb,
    resendCooldownSeconds: Math.max(15, Number(row?.resend_cooldown_seconds || 60)),
    codeExpiryMinutes: Math.max(5, Number(row?.verification_code_expiry_minutes || 15)),
    maxAttempts: Math.max(3, Number(row?.max_verification_attempts || 5)),
  };
}
