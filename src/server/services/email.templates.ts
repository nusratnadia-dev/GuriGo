function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapEmailLayout(params: {
  appName: string;
  preheader: string;
  heading: string;
  bodyHtml: string;
  footerNote?: string;
}): string {
  const appName = escapeHtml(params.appName);
  const heading = escapeHtml(params.heading);
  const footerNote = escapeHtml(
    params.footerNote ||
      `This transactional message was sent by ${params.appName}. If you did not request it, you can safely ignore this email.`
  );

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${heading}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#F4F7F5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;">
    <span style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(params.preheader)}</span>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;background-color:#F4F7F5;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border:1px solid #E2E8F0;border-radius:16px;overflow:hidden;">
            <tr>
              <td style="background-color:#064E3B;padding:24px 28px;">
                <div style="font-size:20px;font-weight:800;letter-spacing:-0.02em;color:#ffffff;">${appName}</div>
                <div style="font-size:12px;color:#A7F3D0;margin-top:4px;">Bangladesh Domestic Travel &amp; BDT Budget Planner</div>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <h1 style="margin:0 0 14px 0;font-size:20px;font-weight:700;color:#0F172A;">${heading}</h1>
                ${params.bodyHtml}
              </td>
            </tr>
            <tr>
              <td style="padding:18px 28px;background-color:#F8FAF9;border-top:1px solid #E2E8F0;font-size:12px;line-height:1.5;color:#64748B;">
                ${footerNote}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export function buildVerificationEmailTemplate(params: {
  appName: string;
  fullName: string;
  code: string;
  verifyLink: string;
  expiresMinutes: number;
}) {
  const safeName = escapeHtml(params.fullName);
  const safeCode = escapeHtml(params.code);
  const safeLink = escapeHtml(params.verifyLink);

  const subject = `Verify your ${params.appName} account`;
  const text = [
    `Hello ${params.fullName},`,
    '',
    `Your ${params.appName} verification code is: ${params.code}`,
    `Or verify directly using this link: ${params.verifyLink}`,
    '',
    `This verification code and link expire in ${params.expiresMinutes} minutes.`,
    'If you did not create this account, please ignore this email.',
  ].join('\n');

  const html = wrapEmailLayout({
    appName: params.appName,
    preheader: `Your ${params.appName} verification code is ${params.code}`,
    heading: 'Verify your email address',
    bodyHtml: `
      <p style="margin:0 0 14px 0;font-size:14px;line-height:1.6;color:#334155;">Hello ${safeName},</p>
      <p style="margin:0 0 18px 0;font-size:14px;line-height:1.6;color:#334155;">
        Use the single-use verification code below or click the button to activate your ${escapeHtml(params.appName)} account.
      </p>
      <div style="margin:20px 0;padding:16px;background-color:#F0FDF4;border:1px solid #BBF7D0;border-radius:12px;text-align:center;">
        <div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#166534;margin-bottom:6px;">Verification Code</div>
        <div style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:28px;font-weight:800;letter-spacing:0.22em;color:#064E3B;">${safeCode}</div>
      </div>
      <p style="margin:22px 0;text-align:center;">
        <a href="${safeLink}" style="display:inline-block;background-color:#064E3B;color:#ffffff;padding:12px 24px;border-radius:8px;text-decoration:none;font-size:14px;font-weight:600;">
          Verify Email Address
        </a>
      </p>
      <p style="margin:0;font-size:12px;line-height:1.6;color:#64748B;">
        This verification code expires in <strong>${params.expiresMinutes} minutes</strong> and can only be used once.
      </p>
    `,
  });

  return { subject, text, html };
}

export function buildWelcomeEmailTemplate(params: {
  appName: string;
  fullName: string;
  loginUrl: string;
}) {
  const safeName = escapeHtml(params.fullName);
  const safeUrl = escapeHtml(params.loginUrl);

  const subject = `Welcome to ${params.appName}!`;
  const text = [
    `Hello ${params.fullName},`,
    '',
    `Welcome to ${params.appName}. Your account is verified and ready to plan domestic trips across Bangladesh.`,
    `Visit your dashboard: ${params.loginUrl}`,
  ].join('\n');

  const html = wrapEmailLayout({
    appName: params.appName,
    preheader: `Welcome to ${params.appName} — start planning your Bangladesh trip.`,
    heading: `Welcome to ${params.appName}`,
    bodyHtml: `
      <p style="margin:0 0 14px 0;font-size:14px;line-height:1.6;color:#334155;">Hello ${safeName},</p>
      <p style="margin:0 0 18px 0;font-size:14px;line-height:1.6;color:#334155;">
        Your email has been verified. You can now explore curated Bangladesh destinations, compare transport fares and hotel rates, and calculate accurate BDT travel budgets.
      </p>
      <p style="margin:22px 0;text-align:center;">
        <a href="${safeUrl}" style="display:inline-block;background-color:#064E3B;color:#ffffff;padding:12px 24px;border-radius:8px;text-decoration:none;font-size:14px;font-weight:600;">
          Open Traveler Dashboard
        </a>
      </p>
    `,
  });

  return { subject, text, html };
}

export function buildPasswordResetEmailTemplate(params: {
  appName: string;
  fullName: string;
  resetLink: string;
  expiresMinutes: number;
}) {
  const safeName = escapeHtml(params.fullName);
  const safeLink = escapeHtml(params.resetLink);

  const subject = `Reset your ${params.appName} password`;
  const text = [
    `Hello ${params.fullName},`,
    '',
    `We received a request to reset your ${params.appName} password.`,
    `Reset your password here: ${params.resetLink}`,
    '',
    `This link expires in ${params.expiresMinutes} minutes.`,
  ].join('\n');

  const html = wrapEmailLayout({
    appName: params.appName,
    preheader: `Password reset instructions for ${params.appName}`,
    heading: 'Reset your password',
    bodyHtml: `
      <p style="margin:0 0 14px 0;font-size:14px;line-height:1.6;color:#334155;">Hello ${safeName},</p>
      <p style="margin:0 0 18px 0;font-size:14px;line-height:1.6;color:#334155;">
        Click the button below to choose a new password. Once reset, all active sessions will be signed out for security.
      </p>
      <p style="margin:22px 0;text-align:center;">
        <a href="${safeLink}" style="display:inline-block;background-color:#064E3B;color:#ffffff;padding:12px 24px;border-radius:8px;text-decoration:none;font-size:14px;font-weight:600;">
          Reset Password
        </a>
      </p>
      <p style="margin:0;font-size:12px;line-height:1.6;color:#64748B;">
        This link expires in <strong>${params.expiresMinutes} minutes</strong>.
      </p>
    `,
  });

  return { subject, text, html };
}

export function buildTestEmailTemplate(params: {
  appName: string;
  provider: string;
  host: string;
  port: number;
  encryptionMethod: string;
  testedBy: string;
}) {
  const timestamp = new Date().toISOString();
  const subject = `[${params.appName}] SMTP Email Gateway Test`;
  const text = [
    `${params.appName} Email Gateway Test Successful`,
    '',
    `Provider: ${params.provider}`,
    `SMTP Host: ${params.host}:${params.port} (${params.encryptionMethod})`,
    `Triggered By: ${params.testedBy}`,
    `Timestamp (UTC): ${timestamp}`,
  ].join('\n');

  const html = wrapEmailLayout({
    appName: params.appName,
    preheader: `SMTP gateway connectivity test from ${params.appName}`,
    heading: 'Email Gateway Connectivity Confirmed',
    bodyHtml: `
      <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;color:#334155;">
        This test message confirms that your dynamic SMTP email gateway configuration in <strong>${escapeHtml(params.appName)}</strong> is active and delivering mail.
      </p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="8" style="border-collapse:collapse;font-size:13px;border:1px solid #E2E8F0;border-radius:8px;">
        <tr style="background-color:#F8FAF9;">
          <td style="font-weight:600;color:#475569;border-bottom:1px solid #E2E8F0;">Provider</td>
          <td style="font-family:ui-monospace,monospace;color:#0F172A;border-bottom:1px solid #E2E8F0;">${escapeHtml(params.provider)}</td>
        </tr>
        <tr>
          <td style="font-weight:600;color:#475569;border-bottom:1px solid #E2E8F0;">SMTP Endpoint</td>
          <td style="font-family:ui-monospace,monospace;color:#0F172A;border-bottom:1px solid #E2E8F0;">${escapeHtml(params.host)}:${params.port} (${escapeHtml(params.encryptionMethod)})</td>
        </tr>
        <tr style="background-color:#F8FAF9;">
          <td style="font-weight:600;color:#475569;border-bottom:1px solid #E2E8F0;">Initiated By</td>
          <td style="color:#0F172A;border-bottom:1px solid #E2E8F0;">${escapeHtml(params.testedBy)}</td>
        </tr>
        <tr>
          <td style="font-weight:600;color:#475569;">Timestamp (UTC)</td>
          <td style="font-family:ui-monospace,monospace;color:#0F172A;">${escapeHtml(timestamp)}</td>
        </tr>
      </table>
    `,
  });

  return { subject, text, html };
}
