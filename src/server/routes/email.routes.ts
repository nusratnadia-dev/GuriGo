import { Router } from 'express';
import { z } from 'zod';
import { recordAuditLog, requireAdmin, type AuthRequest } from '../middleware/auth.ts';
import {
  getEmailGatewaySettingsDTO,
  setEmailGatewayEnabled,
  updateEmailGatewaySettings,
} from '../services/email.config.ts';
import { verifyAndSendTestEmail } from '../services/email.service.ts';

export const emailSettingsRouter = Router();

const updateEmailGatewaySchema = z
  .object({
    provider: z.enum(['GMAIL_SMTP', 'CUSTOM_SMTP', 'SMTP_COMPATIBLE', 'BREVO_API']),
    isEnabled: z.boolean().default(false),
    smtpHost: z.string().trim().max(191),
    smtpPort: z.coerce.number().int().min(1).max(65535),
    smtpUsername: z.string().trim().max(191).default(''),
    smtpPassword: z.string().max(500).optional(),
    clearSavedPassword: z.boolean().optional(),
    encryptionMethod: z.enum(['NONE', 'STARTTLS', 'TLS_SSL']).default('STARTTLS'),
    senderEmail: z.string().trim().email('Sender email must be a valid email address.').max(191),
    senderName: z.string().trim().min(1, 'Sender display name is required.').max(120),
    replyToEmail: z
      .string()
      .trim()
      .email('Reply-to address must be a valid email.')
      .max(191)
      .optional()
      .or(z.literal('')),
    verificationEnabled: z.boolean().default(false),
    verificationCodeExpiryMinutes: z.coerce.number().int().min(5).max(1440).default(15),
    resendCooldownSeconds: z.coerce.number().int().min(15).max(3600).default(60),
    maxVerificationAttempts: z.coerce.number().int().min(3).max(20).default(5),
    testEmailAddress: z
      .string()
      .trim()
      .email('Test email address must be valid.')
      .max(191)
      .optional()
      .or(z.literal('')),
  })
  .superRefine((data, ctx) => {
    if (data.provider !== 'GMAIL_SMTP' && data.provider !== 'BREVO_API' && !data.smtpHost.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['smtpHost'],
        message: 'SMTP hostname is required for custom SMTP providers.',
      });
    }
    if (data.isEnabled && data.provider !== 'BREVO_API' && !data.smtpUsername.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['smtpUsername'],
        message: 'SMTP username is required when enabling the email gateway.',
      });
    }
  });

const testEmailSchema = z.object({
  recipient: z.string().trim().email('Please provide a valid recipient email address.').max(191),
});

emailSettingsRouter.get('/', requireAdmin('settings.manage'), async (_req, res) => {
  try {
    const settings = await getEmailGatewaySettingsDTO();
    return res.json({ settings });
  } catch (error) {
    console.error('Get email gateway settings error:', error);
    return res.status(500).json({ error: 'Unable to load email gateway settings.' });
  }
});

emailSettingsRouter.put('/', requireAdmin('settings.manage'), async (req: AuthRequest, res) => {
  try {
    const parsed = updateEmailGatewaySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid email gateway configuration.',
      });
    }

    const updated = await updateEmailGatewaySettings(parsed.data, req.user!.email);
    await recordAuditLog({
      admin: req.user!,
      actionType: 'EMAIL_GATEWAY_UPDATED',
      resourceType: 'EMAIL_GATEWAY',
      resourceId: updated.id,
      metadata: {
        provider: updated.provider,
        smtpHost: updated.smtpHost,
        smtpPort: updated.smtpPort,
        isEnabled: updated.isEnabled,
        encryptionMethod: updated.encryptionMethod,
        passwordUpdated: Boolean(parsed.data.smtpPassword?.trim()),
      },
    });

    return res.json({
      settings: updated,
      message: 'Email gateway settings saved securely.',
    });
  } catch (error: any) {
    console.error('Update email gateway settings error:', error);
    return res.status(400).json({
      error: error?.message || 'Unable to save email gateway settings.',
    });
  }
});

emailSettingsRouter.post('/test', requireAdmin('settings.manage'), async (req: AuthRequest, res) => {
  try {
    const parsed = testEmailSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Valid test recipient email is required.',
      });
    }

    const result = await verifyAndSendTestEmail({
      recipient: parsed.data.recipient,
      adminEmail: req.user!.email,
    });
    const settings = await getEmailGatewaySettingsDTO();

    await recordAuditLog({
      admin: req.user!,
      actionType: result.delivered ? 'EMAIL_GATEWAY_TEST_PASSED' : 'EMAIL_GATEWAY_TEST_FAILED',
      resourceType: 'EMAIL_GATEWAY',
      resourceId: settings.id,
      metadata: {
        recipient: parsed.data.recipient,
        provider: result.provider,
        delivered: result.delivered,
      },
    });

    if (!result.delivered) {
      return res.status(422).json({
        error: result.message,
        result,
        settings,
      });
    }

    return res.json({
      message: result.message,
      result,
      settings,
    });
  } catch (error: any) {
    console.error('Test email error:', error);
    return res.status(500).json({ error: 'Unable to execute SMTP connectivity test.' });
  }
});

emailSettingsRouter.post('/enable', requireAdmin('settings.manage'), async (req: AuthRequest, res) => {
  try {
    const current = await getEmailGatewaySettingsDTO();
    const isBrevoReady = current.provider === 'BREVO_API' && current.hasPassword && current.senderEmail;
    const isSmtpReady =
      current.provider !== 'BREVO_API' && current.smtpHost && current.smtpUsername && current.hasPassword;
    if (!isBrevoReady && !isSmtpReady) {
      return res.status(400).json({
        error:
          current.provider === 'BREVO_API'
            ? 'Configure and save your Brevo API key and sender email before enabling the gateway.'
            : 'Configure and save SMTP host, username, and password before enabling the gateway.',
      });
    }
    const settings = await setEmailGatewayEnabled(true, req.user!.email);
    await recordAuditLog({
      admin: req.user!,
      actionType: 'EMAIL_GATEWAY_ENABLED',
      resourceType: 'EMAIL_GATEWAY',
      resourceId: settings.id,
    });
    return res.json({ settings, message: 'Email gateway enabled.' });
  } catch (error) {
    return res.status(500).json({ error: 'Unable to enable email gateway.' });
  }
});

emailSettingsRouter.post('/disable', requireAdmin('settings.manage'), async (req: AuthRequest, res) => {
  try {
    const settings = await setEmailGatewayEnabled(false, req.user!.email);
    await recordAuditLog({
      admin: req.user!,
      actionType: 'EMAIL_GATEWAY_DISABLED',
      resourceType: 'EMAIL_GATEWAY',
      resourceId: settings.id,
    });
    return res.json({ settings, message: 'Email gateway disabled.' });
  } catch (error) {
    return res.status(500).json({ error: 'Unable to disable email gateway.' });
  }
});
