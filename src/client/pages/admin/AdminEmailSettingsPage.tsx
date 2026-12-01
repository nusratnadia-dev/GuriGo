import {
  CheckCircle2,
  KeyRound,
  Lock,
  Mail,
  Power,
  Send,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import type {
  EmailEncryptionMethod,
  EmailGatewaySettingsDTO,
  EmailProvider,
} from '../../../shared/types.ts';
import { AdminLayout } from '../../components/AdminLayout.tsx';
import { apiRequest } from '../../lib/api.ts';

const PROVIDER_OPTIONS: Array<{
  value: EmailProvider;
  label: string;
  helper: string;
  defaultHost?: string;
  defaultPort?: number;
  defaultEncryption?: EmailEncryptionMethod;
}> = [
  {
    value: 'GMAIL_SMTP',
    label: 'Gmail SMTP (App Password)',
    helper:
      'Uses smtp.gmail.com on port 587 with STARTTLS. Generate a 16-character Google App Password (do not use your regular Gmail password).',
    defaultHost: 'smtp.gmail.com',
    defaultPort: 587,
    defaultEncryption: 'STARTTLS',
  },
  {
    value: 'CUSTOM_SMTP',
    label: 'Custom SMTP Server',
    helper: 'Connect any self-hosted or organizational SMTP server using STARTTLS, TLS/SSL, or plain SMTP.',
  },
  {
    value: 'SMTP_COMPATIBLE',
    label: 'Other SMTP-Compatible Provider',
    helper: 'Works with Brevo SMTP, Mailgun, Postmark SMTP, Zoho Mail, Outlook/Office 365, or Amazon SES SMTP.',
  },
  {
    value: 'BREVO_API',
    label: 'Brevo HTTP API (Transactional v3)',
    helper:
      'Sends emails over HTTPS (port 443) via api.brevo.com — recommended on Railway and cloud hosts where outbound SMTP ports may be blocked. Create an API key in Brevo -> SMTP & API -> API Keys.',
    defaultHost: 'api.brevo.com',
    defaultPort: 443,
    defaultEncryption: 'TLS_SSL',
  },
];

export function AdminEmailSettingsPage() {
  const [settings, setSettings] = useState<EmailGatewaySettingsDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [toggling, setToggling] = useState(false);

  const [provider, setProvider] = useState<EmailProvider>('GMAIL_SMTP');
  const [isEnabled, setIsEnabled] = useState(false);
  const [smtpHost, setSmtpHost] = useState('smtp.gmail.com');
  const [smtpPort, setSmtpPort] = useState(587);
  const [smtpUsername, setSmtpUsername] = useState('');
  const [smtpPassword, setSmtpPassword] = useState('');
  const [clearSavedPassword, setClearSavedPassword] = useState(false);
  const [encryptionMethod, setEncryptionMethod] = useState<EmailEncryptionMethod>('STARTTLS');
  const [senderEmail, setSenderEmail] = useState('');
  const [senderName, setSenderName] = useState('GhuriGo');
  const [replyToEmail, setReplyToEmail] = useState('');
  const [verificationEnabled, setVerificationEnabled] = useState(false);
  const [codeExpiryMinutes, setCodeExpiryMinutes] = useState(15);
  const [resendCooldownSeconds, setResendCooldownSeconds] = useState(60);
  const [maxAttempts, setMaxAttempts] = useState(5);
  const [testEmailAddress, setTestEmailAddress] = useState('');

  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  const applyDto = (s: EmailGatewaySettingsDTO) => {
    setSettings(s);
    setProvider(s.provider);
    setIsEnabled(s.isEnabled);
    setSmtpHost(s.smtpHost);
    setSmtpPort(s.smtpPort);
    setSmtpUsername(s.smtpUsername);
    setSmtpPassword('');
    setClearSavedPassword(false);
    setEncryptionMethod(s.encryptionMethod);
    setSenderEmail(s.senderEmail);
    setSenderName(s.senderName);
    setReplyToEmail(s.replyToEmail);
    setVerificationEnabled(s.verificationEnabled);
    setCodeExpiryMinutes(s.verificationCodeExpiryMinutes);
    setResendCooldownSeconds(s.resendCooldownSeconds);
    setMaxAttempts(s.maxVerificationAttempts);
    setTestEmailAddress(s.testEmailAddress);
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest<{ settings: EmailGatewaySettingsDTO }>('/api/admin/email-settings')
      .then((res) => {
        if (active && res.settings) applyDto(res.settings);
      })
      .catch((err: any) => {
        if (active) setError(err?.message || 'Unable to load email gateway settings.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleProviderChange = (nextProvider: EmailProvider) => {
    const prevProvider = provider;
    setProvider(nextProvider);
    const preset = PROVIDER_OPTIONS.find((p) => p.value === nextProvider);
    if (preset?.defaultHost) {
      setSmtpHost(preset.defaultHost);
    } else if (prevProvider === 'BREVO_API' || prevProvider === 'GMAIL_SMTP') {
      setSmtpHost('');
    }
    if (preset?.defaultPort) {
      setSmtpPort(preset.defaultPort);
    } else if (prevProvider === 'BREVO_API') {
      setSmtpPort(587);
    }
    if (preset?.defaultEncryption) {
      setEncryptionMethod(preset.defaultEncryption);
    } else if (prevProvider === 'BREVO_API') {
      setEncryptionMethod('STARTTLS');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setSaving(true);
    try {
      const res = await apiRequest<{ settings: EmailGatewaySettingsDTO; message: string }>(
        '/api/admin/email-settings',
        {
          method: 'PUT',
          body: {
            provider,
            isEnabled,
            smtpHost,
            smtpPort: Number(smtpPort),
            smtpUsername,
            smtpPassword: smtpPassword.trim() || undefined,
            clearSavedPassword,
            encryptionMethod,
            senderEmail,
            senderName,
            replyToEmail,
            verificationEnabled,
            verificationCodeExpiryMinutes: Number(codeExpiryMinutes),
            resendCooldownSeconds: Number(resendCooldownSeconds),
            maxVerificationAttempts: Number(maxAttempts),
            testEmailAddress,
          },
        }
      );
      applyDto(res.settings);
      setFeedback(res.message);
    } catch (err: any) {
      setError(err?.message || 'Failed to save email gateway settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleGateway = async (enable: boolean) => {
    setError(null);
    setFeedback(null);
    setToggling(true);
    try {
      const res = await apiRequest<{ settings: EmailGatewaySettingsDTO; message: string }>(
        `/api/admin/email-settings/${enable ? 'enable' : 'disable'}`,
        { method: 'POST' }
      );
      applyDto(res.settings);
      setFeedback(res.message);
    } catch (err: any) {
      setError(err?.message || 'Unable to update gateway status.');
    } finally {
      setToggling(false);
    }
  };

  const handleSendTest = async () => {
    setError(null);
    setTestResult(null);
    if (!testEmailAddress.trim()) {
      setError('Enter a recipient email address to send a test email.');
      return;
    }
    setTesting(true);
    try {
      const res = await apiRequest<{
        message: string;
        settings?: EmailGatewaySettingsDTO;
      }>('/api/admin/email-settings/test', {
        method: 'POST',
        body: { recipient: testEmailAddress.trim() },
      });
      if (res.settings) applyDto(res.settings);
      setTestResult({ ok: true, message: res.message });
    } catch (err: any) {
      setTestResult({ ok: false, message: err?.message || 'SMTP test email failed.' });
      // Refresh settings to show updated last_test_status
      apiRequest<{ settings: EmailGatewaySettingsDTO }>('/api/admin/email-settings')
        .then((r) => r.settings && applyDto(r.settings))
        .catch(() => {});
    } finally {
      setTesting(false);
    }
  };

  const selectedProviderInfo = PROVIDER_OPTIONS.find((p) => p.value === provider);

  return (
    <AdminLayout title="Email Gateway Settings">
      <div className="max-w-4xl space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
              Email Gateway Settings
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Configure dynamic SMTP providers, encrypted credentials, and verification delivery policies without editing source code.
            </p>
          </div>
          {settings && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={toggling}
                onClick={() => handleToggleGateway(!settings.isEnabled)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 ${
                  settings.isEnabled
                    ? 'bg-amber-100 text-amber-900 border border-amber-300 hover:bg-amber-200'
                    : 'bg-[#064E3B] text-white hover:bg-[#065F46]'
                }`}
              >
                <Power className="w-3.5 h-3.5" />
                <span>{settings.isEnabled ? 'Disable Gateway' : 'Enable Gateway'}</span>
              </button>
            </div>
          )}
        </div>

        {feedback && (
          <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}

        {error && (
          <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="space-y-4">
            <div className="h-24 rounded-xl bg-white border border-slate-200 animate-pulse" />
            <div className="h-96 rounded-xl bg-white border border-slate-200 animate-pulse" />
          </div>
        ) : (
          settings && (
            <>
              {/* Live Gateway & Environment Policy Summary */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
                  <div className="text-xs font-medium text-slate-500">Gateway Status</div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-block w-2.5 h-2.5 rounded-full ${
                        settings.isEnabled ? 'bg-emerald-600' : 'bg-slate-400'
                      }`}
                    />
                    <span className="text-sm font-bold text-slate-900">
                      {settings.isEnabled ? 'Active' : 'Disabled'} · {settings.provider}
                    </span>
                  </div>
                  <div className="text-xs font-mono text-slate-500 truncate">
                    {settings.provider === 'BREVO_API'
                      ? 'HTTPS API · api.brevo.com (TLS 443)'
                      : `${settings.smtpHost}:${settings.smtpPort} (${settings.encryptionMethod})`}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
                  <div className="text-xs font-medium text-slate-500">Email Verification Policy</div>
                  <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                    <ShieldCheck className="w-4 h-4 text-[#064E3B]" />
                    <span>
                      {settings.effectiveVerificationRequired ? 'Mandatory (Enabled)' : 'Bypassed (Local Dev)'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500">
                    Env: <span className="font-mono">{settings.environmentPolicy.nodeEnv}</span>
                    {settings.environmentPolicy.envVerificationFlag !== null && (
                      <>
                        {' '}·{' '}
                        <span className="font-mono">
                          EMAIL_VERIFICATION_ENABLED={settings.environmentPolicy.envVerificationFlag}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
                  <div className="text-xs font-medium text-slate-500">Last SMTP Verification</div>
                  <div className="text-sm font-bold text-slate-900">
                    {settings.lastTestStatus === 'SUCCESS' ? (
                      <span className="text-emerald-700">Verified &amp; Delivered</span>
                    ) : settings.lastTestStatus === 'FAILED' ? (
                      <span className="text-red-700">Connection Failed</span>
                    ) : (
                      <span className="text-slate-500">Not tested yet</span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 truncate">
                    {settings.lastTestedAt
                      ? `Tested ${String(settings.lastTestedAt).slice(0, 19).replace('T', ' ')}`
                      : settings.updatedAt
                      ? `Updated ${String(settings.updatedAt).slice(0, 19).replace('T', ' ')}`
                      : 'Save settings and send a test email'}
                  </div>
                </div>
              </div>

              {settings.environmentPolicy.envOverridesDb && (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 flex items-start gap-2.5">
                  <Lock className="w-4 h-4 text-[#064E3B] shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold text-slate-900">
                      {settings.environmentPolicy.isProductionLocked
                        ? 'Production Security Lock Active: '
                        : 'Environment Variable Authoritative: '}
                    </span>
                    {settings.environmentPolicy.isProductionLocked
                      ? 'NODE_ENV=production enforces mandatory email verification and cannot be disabled from the Admin UI.'
                      : `EMAIL_VERIFICATION_ENABLED=${settings.environmentPolicy.envVerificationFlag} is currently set in .env and governs verification enforcement locally.`}
                  </div>
                </div>
              )}

              {/* SMTP & Verification Configuration Form */}
              <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
                <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                  <Mail className="w-4 h-4 text-[#064E3B]" />
                  <h2 className="text-sm font-bold text-slate-900">Provider &amp; Transport Configuration</h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Email Provider
                    </label>
                    <select
                      value={provider}
                      onChange={(e) => handleProviderChange(e.target.value as EmailProvider)}
                      className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                    >
                      {PROVIDER_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    {selectedProviderInfo && (
                      <p className="mt-1.5 text-xs text-slate-500">{selectedProviderInfo.helper}</p>
                    )}
                  </div>

                  {provider === 'BREVO_API' ? (
                    <div className="sm:col-span-2 rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-[11px] font-semibold text-slate-600">Brevo Transactional API Endpoint</div>
                        <div className="text-xs font-mono text-slate-900">
                          https://api.brevo.com/v3/smtp/email
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                        HTTPS · Port 443
                      </span>
                    </div>
                  ) : (
                    <>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          SMTP Hostname
                        </label>
                        <input
                          type="text"
                          required
                          value={smtpHost}
                          onChange={(e) => setSmtpHost(e.target.value)}
                          placeholder="smtp.gmail.com"
                          className="w-full px-3.5 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                            SMTP Port
                          </label>
                          <input
                            type="number"
                            required
                            min={1}
                            max={65535}
                            value={smtpPort}
                            onChange={(e) => setSmtpPort(Number(e.target.value))}
                            className="w-full px-3.5 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                            Encryption
                          </label>
                          <select
                            value={encryptionMethod}
                            onChange={(e) => setEncryptionMethod(e.target.value as EmailEncryptionMethod)}
                            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                          >
                            <option value="STARTTLS">STARTTLS (587)</option>
                            <option value="TLS_SSL">TLS / SSL (465)</option>
                            <option value="NONE">None (Unencrypted)</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          SMTP Username
                        </label>
                        <input
                          type="text"
                          value={smtpUsername}
                          onChange={(e) => setSmtpUsername(e.target.value)}
                          placeholder="your-account@gmail.com"
                          autoComplete="off"
                          className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg"
                        />
                      </div>
                    </>
                  )}

                  <div className={provider === 'BREVO_API' ? 'sm:col-span-2' : ''}>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-semibold text-slate-700">
                        {provider === 'BREVO_API'
                          ? 'Brevo API Key'
                          : provider === 'GMAIL_SMTP'
                          ? 'Gmail App Password'
                          : 'SMTP Password'}
                      </label>
                      <span
                        className={`text-[11px] font-medium flex items-center gap-1 ${
                          settings.hasPassword ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        <KeyRound className="w-3 h-3" />
                        {settings.hasPassword
                          ? provider === 'BREVO_API'
                            ? 'Encrypted API key saved'
                            : 'Encrypted password saved'
                          : 'Not configured'}
                      </span>
                    </div>
                    <input
                      type="password"
                      value={smtpPassword}
                      onChange={(e) => setSmtpPassword(e.target.value)}
                      placeholder={
                        settings.hasPassword
                          ? '•••••••••••• (leave blank to preserve saved secret)'
                          : provider === 'BREVO_API'
                          ? 'xkeysib-...'
                          : 'Enter SMTP / App Password'
                      }
                      autoComplete="new-password"
                      className="w-full px-3.5 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                    />
                    {settings.hasPassword && (
                      <label className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                        <input
                          type="checkbox"
                          checked={clearSavedPassword}
                          onChange={(e) => setClearSavedPassword(e.target.checked)}
                        />
                        <span>
                          {provider === 'BREVO_API'
                            ? 'Clear saved encrypted API key on save'
                            : 'Clear saved encrypted password on save'}
                        </span>
                      </label>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 border-b border-slate-100 pb-3 pt-2">
                  <h2 className="text-sm font-bold text-slate-900">Sender &amp; Verification Delivery Settings</h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Sender Email Address
                    </label>
                    <input
                      type="email"
                      required
                      value={senderEmail}
                      onChange={(e) => setSenderEmail(e.target.value)}
                      placeholder="noreply@ghurigo.com.bd"
                      className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Sender Display Name
                    </label>
                    <input
                      type="text"
                      required
                      value={senderName}
                      onChange={(e) => setSenderName(e.target.value)}
                      placeholder="GhuriGo"
                      className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Reply-To Address (Optional)
                    </label>
                    <input
                      type="email"
                      value={replyToEmail}
                      onChange={(e) => setReplyToEmail(e.target.value)}
                      placeholder="support@ghurigo.com.bd"
                      className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Code Expiration (Minutes)
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={1440}
                      value={codeExpiryMinutes}
                      onChange={(e) => setCodeExpiryMinutes(Number(e.target.value))}
                      className="w-full px-3.5 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Resend Cooldown (Seconds)
                    </label>
                    <input
                      type="number"
                      min={15}
                      max={3600}
                      value={resendCooldownSeconds}
                      onChange={(e) => setResendCooldownSeconds(Number(e.target.value))}
                      className="w-full px-3.5 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Max Code Attempts
                    </label>
                    <input
                      type="number"
                      min={3}
                      max={20}
                      value={maxAttempts}
                      onChange={(e) => setMaxAttempts(Number(e.target.value))}
                      className="w-full px-3.5 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-100">
                  <div className="flex flex-wrap items-center gap-6">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={isEnabled}
                        onChange={(e) => setIsEnabled(e.target.checked)}
                      />
                      <span>Enable Email Gateway</span>
                    </label>

                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={verificationEnabled}
                        disabled={settings.environmentPolicy.isProductionLocked}
                        onChange={(e) => setVerificationEnabled(e.target.checked)}
                      />
                      <span>Enable Email Verification (when env flag unset)</span>
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2.5 rounded-lg text-xs font-semibold text-white bg-[#064E3B] hover:bg-[#065F46] disabled:opacity-50"
                  >
                    {saving ? 'Encrypting & Saving...' : 'Save Email Gateway Settings'}
                  </button>
                </div>
              </form>

              {/* Live SMTP Verification & Test Email */}
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    {provider === 'BREVO_API' ? 'Brevo HTTP API & Test Email' : 'SMTP Connectivity & Test Email'}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {provider === 'BREVO_API'
                      ? 'Save your configuration above, then send a real test email via Brevo HTTP API v3 (https://api.brevo.com/v3/smtp/email).'
                      : 'Save your configuration above, then send a real test email. GhuriGo performs a live SMTP handshake before reporting delivery status.'}
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="email"
                    value={testEmailAddress}
                    onChange={(e) => setTestEmailAddress(e.target.value)}
                    placeholder="recipient@example.com"
                    className="flex-1 px-3.5 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                  <button
                    type="button"
                    disabled={testing}
                    onClick={handleSendTest}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2 rounded-lg text-xs font-semibold text-white bg-[#064E3B] hover:bg-[#065F46] disabled:opacity-50 shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>
                      {testing ? (provider === 'BREVO_API' ? 'Sending via Brevo...' : 'Testing SMTP...') : 'Send Test Email'}
                    </span>
                  </button>
                </div>

                {testResult && (
                  <div
                    className={`p-3.5 rounded-lg border text-xs ${
                      testResult.ok
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-red-50 border-red-200 text-red-800'
                    }`}
                  >
                    {testResult.message}
                  </div>
                )}

                {!testResult && settings.lastTestMessage && (
                  <div
                    className={`p-3.5 rounded-lg border text-xs ${
                      settings.lastTestStatus === 'SUCCESS'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-amber-50 border-amber-200 text-amber-900'
                    }`}
                  >
                    <strong>Last recorded test:</strong> {settings.lastTestMessage}
                  </div>
                )}
              </div>
            </>
          )
        )}
      </div>
    </AdminLayout>
  );
}
