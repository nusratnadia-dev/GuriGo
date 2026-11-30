import nodemailer from 'nodemailer';
import {
  recordEmailTestResult,
  resolveActiveSmtpConfig,
  type ResolvedSmtpTransportConfig,
} from './email.config.ts';
import { buildTestEmailTemplate } from './email.templates.ts';

export interface EmailSendResult {
  delivered: boolean;
  provider: string;
  message: string;
}

function buildFromHeader(cfg: ResolvedSmtpTransportConfig): string {
  const cleanName = cfg.senderName.replace(/[\r\n"<>]/g, '').trim() || 'GhuriGo';
  return `"${cleanName}" <${cfg.senderEmail}>`;
}

function formatSafeSmtpError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err || 'Unknown SMTP error');
  // Strip anything resembling auth secrets/tokens while keeping useful diagnostics
  return msg.replace(/(auth|pass|password|token)=[^\s;]+/gi, '$1=[REDACTED]').slice(0, 320);
}

function createNodemailerTransport(cfg: ResolvedSmtpTransportConfig) {
  return nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    requireTLS: cfg.requireTLS,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    auth: {
      user: cfg.username,
      pass: cfg.password,
    },
  });
}

export async function sendTransactionalEmail(params: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<EmailSendResult> {
  // 1. Dynamic DB-configured SMTP gateway (or .env SMTP fallback when DB gateway is disabled)
  let smtpConfig: ResolvedSmtpTransportConfig | null = null;
  try {
    smtpConfig = await resolveActiveSmtpConfig();
  } catch (err) {
    return {
      delivered: false,
      provider: 'smtp',
      message: `Email configuration decryption failed: ${formatSafeSmtpError(err)}`,
    };
  }

  if (smtpConfig) {
    try {
      const transporter = createNodemailerTransport(smtpConfig);
      await transporter.sendMail({
        from: buildFromHeader(smtpConfig),
        to: params.to,
        replyTo: smtpConfig.replyToEmail || undefined,
        subject: params.subject,
        text: params.text,
        html: params.html,
      });
      return {
        delivered: true,
        provider: smtpConfig.provider,
        message: `Email dispatched via ${smtpConfig.provider}.`,
      };
    } catch (err) {
      return {
        delivered: false,
        provider: smtpConfig.provider,
        message: `SMTP delivery failed: ${formatSafeSmtpError(err)}`,
      };
    }
  }

  // 2. Optional Resend fallback from environment
  if (process.env.RESEND_API_KEY) {
    const from = process.env.EMAIL_FROM || 'GhuriGo <noreply@ghurigo.local>';
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [params.to],
          subject: params.subject,
          html: params.html,
          text: params.text,
        }),
      });
      if (response.ok) {
        return {
          delivered: true,
          provider: 'resend',
          message: 'Email dispatched via Resend.',
        };
      }
      return {
        delivered: false,
        provider: 'resend',
        message: 'Resend API returned an error while sending email.',
      };
    } catch {
      return {
        delivered: false,
        provider: 'resend',
        message: 'Unable to reach Resend email service.',
      };
    }
  }

  return {
    delivered: false,
    provider: 'unconfigured',
    message:
      'No active email gateway is configured. Configure SMTP settings in Admin -> Email Gateway Settings.',
  };
}

/**
 * Verifies live SMTP handshake & authentication, then sends a real diagnostic test email.
 * Never fakes success and never logs or returns credentials.
 */
export async function verifyAndSendTestEmail(params: {
  recipient: string;
  adminEmail: string;
}): Promise<EmailSendResult> {
  let smtpConfig: ResolvedSmtpTransportConfig | null = null;
  try {
    smtpConfig = await resolveActiveSmtpConfig({ requireDbGateway: true });
  } catch (err) {
    const safeMsg = formatSafeSmtpError(err);
    await recordEmailTestResult({ status: 'FAILED', message: safeMsg, recipient: params.recipient });
    return {
      delivered: false,
      provider: 'smtp',
      message: safeMsg,
    };
  }

  if (!smtpConfig) {
    const msg =
      'Incomplete SMTP configuration. Please provide SMTP host, port, username, password/app password, and sender email, then save before testing.';
    await recordEmailTestResult({ status: 'FAILED', message: msg, recipient: params.recipient });
    return {
      delivered: false,
      provider: 'unconfigured',
      message: msg,
    };
  }

  const transporter = createNodemailerTransport(smtpConfig);
  try {
    await transporter.verify();
    const template = buildTestEmailTemplate({
      appName: 'GhuriGo',
      provider: smtpConfig.provider,
      host: smtpConfig.host,
      port: smtpConfig.port,
      encryptionMethod: smtpConfig.secure ? 'TLS_SSL' : smtpConfig.requireTLS ? 'STARTTLS' : 'NONE',
      testedBy: params.adminEmail,
    });

    await transporter.sendMail({
      from: buildFromHeader(smtpConfig),
      to: params.recipient,
      replyTo: smtpConfig.replyToEmail || undefined,
      subject: template.subject,
      text: template.text,
      html: template.html,
    });

    const successMsg = `SMTP connection verified and test email sent to ${params.recipient} via ${smtpConfig.host}:${smtpConfig.port}.`;
    await recordEmailTestResult({
      status: 'SUCCESS',
      message: successMsg,
      recipient: params.recipient,
    });
    return {
      delivered: true,
      provider: smtpConfig.provider,
      message: successMsg,
    };
  } catch (err) {
    const failMsg = `SMTP test failed: ${formatSafeSmtpError(err)}`;
    await recordEmailTestResult({
      status: 'FAILED',
      message: failMsg,
      recipient: params.recipient,
    });
    return {
      delivered: false,
      provider: smtpConfig.provider,
      message: failMsg,
    };
  }
}

export async function isEmailGatewayConfiguredForProduction(): Promise<{
  ok: boolean;
  reason?: string;
}> {
  if (process.env.RESEND_API_KEY?.trim()) {
    return { ok: true };
  }

  const cfg = await resolveActiveSmtpConfig().catch(() => null);
  if (cfg && cfg.host && cfg.username && cfg.password && cfg.senderEmail) {
    return { ok: true };
  }

  return {
    ok: false,
    reason:
      'Production startup requires an active email gateway (enabled DB Email Gateway Settings or RESEND_API_KEY / SMTP_* in environment).',
  };
}
