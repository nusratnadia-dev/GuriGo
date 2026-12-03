import { CheckCircle2, MailCheck, RefreshCw, ShieldAlert } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { PublicLayout } from '../../components/PublicLayout.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiRequest } from '../../lib/api.ts';

function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <PublicLayout>
      <div className="max-w-md mx-auto px-4 py-16 sm:py-20">
        <div className="bg-white border border-slate-200 rounded-2xl p-7 sm:p-8 space-y-6">
          <div className="space-y-1.5">
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">{title}</h1>
            <p className="text-sm text-slate-600">{subtitle}</p>
          </div>
          {children}
        </div>
      </div>
    </PublicLayout>
  );
}

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const rawRedirect = searchParams.get('redirect');
  const safeRedirect =
    rawRedirect && rawRedirect.startsWith('/') && !rawRedirect.startsWith('//') ? rawRedirect : null;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const { user: loggedIn, emailVerificationRequired } = await login(email, password);
      if (emailVerificationRequired && !loggedIn.emailVerified) {
        navigate('/verify-email');
      } else if (loggedIn.role === 'ADMIN' || loggedIn.role === 'SUPER_ADMIN') {
        navigate(safeRedirect?.startsWith('/admin') ? safeRedirect : '/admin/dashboard');
      } else {
        navigate(safeRedirect || '/');
      }
    } catch (err: any) {
      setError(err?.message || 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Sign In to GhuriGo"
      subtitle="Access your saved Bangladesh travel plans, BDT estimates, and bookings."
    >
      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
          {error}
        </div>
      )}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">Email Address</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@gmail.com"
            className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
          />
        </div>
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-xs font-semibold text-slate-700">Password</label>
            <Link to="/forgot-password" className="text-xs font-medium text-[#064E3B] hover:underline">
              Forgot password?
            </Link>
          </div>
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
          />
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="w-full py-2.5 rounded-lg text-sm font-semibold text-white bg-[#064E3B] hover:bg-[#065F46] disabled:opacity-50"
        >
          {submitting ? 'Signing in...' : 'Sign In'}
        </button>
      </form>
      <div className="pt-2 border-t border-slate-100 text-center text-xs text-slate-600 space-y-2">
        <p>
          New to GhuriGo?{' '}
          <Link to="/register" className="font-semibold text-[#064E3B] hover:underline">
            Create an account
          </Link>
        </p>
        <p>
          Administrator?{' '}
          <Link to="/admin" className="font-semibold text-slate-800 hover:underline">
            Open Admin Portal
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}

export function RegisterPage() {
  const { register, emailVerificationRequired } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await register({ fullName, email, password, confirmPassword });
      if (res.emailVerificationRequired) {
        navigate('/verify-email');
      } else {
        navigate('/');
      }
    } catch (err: any) {
      setError(err?.message || 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Create Your Account"
      subtitle="Register with your email address to plan domestic trips and save BDT budgets."
    >
      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
          {error}
        </div>
      )}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">Full Name</label>
          <input
            type="text"
            required
            minLength={2}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Rafiqul Islam"
            className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">Email Address (Gmail supported)</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@gmail.com"
            className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">Password</label>
          <input
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="At least 8 characters with letters & numbers"
            className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">Confirm Password</label>
          <input
            type="password"
            required
            minLength={8}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
          />
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="w-full py-2.5 rounded-lg text-sm font-semibold text-white bg-[#064E3B] hover:bg-[#065F46] disabled:opacity-50"
        >
          {submitting
            ? 'Creating Account...'
            : emailVerificationRequired
            ? 'Register & Send Verification Email'
            : 'Create Account'}
        </button>
      </form>
      <div className="pt-2 border-t border-slate-100 text-center text-xs text-slate-600">
        Already registered?{' '}
        <Link to="/login" className="font-semibold text-[#064E3B] hover:underline">
          Sign in
        </Link>
      </div>
    </AuthShell>
  );
}

export function VerifyEmailPage() {
  const { user, emailVerificationRequired, setUser } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const tokenFromUrl = searchParams.get('token');
  const [emailInput, setEmailInput] = useState(user?.email || '');
  const [codeInput, setCodeInput] = useState('');
  const [status, setStatus] = useState<'pending' | 'verifying' | 'verified' | 'error'>(
    user?.emailVerified ? 'verified' : tokenFromUrl ? 'verifying' : 'pending'
  );
  const [message, setMessage] = useState<string | null>(null);
  const [resending, setResending] = useState(false);

  const verifyWithToken = async (tok: string) => {
    setStatus('verifying');
    setMessage(null);
    try {
      const res = await apiRequest<{ verified: boolean; user: any; message: string }>(
        '/api/auth/verify-email',
        { method: 'POST', body: { token: tok } }
      );
      if (res.user) setUser(res.user);
      setStatus('verified');
      setMessage(res.message);
    } catch (err: any) {
      setStatus('error');
      setMessage(err?.message || 'Verification token is invalid or expired.');
    }
  };

  const verifyWithCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEmail = (emailInput || user?.email || '').trim();
    if (!targetEmail || !codeInput.trim()) {
      setStatus('error');
      setMessage('Enter your registered email address and 6-digit verification code.');
      return;
    }
    setStatus('verifying');
    setMessage(null);
    try {
      const res = await apiRequest<{ verified: boolean; user: any; message: string }>(
        '/api/auth/verify-email',
        { method: 'POST', body: { email: targetEmail, code: codeInput.trim() } }
      );
      if (res.user) setUser(res.user);
      setStatus('verified');
      setMessage(res.message);
    } catch (err: any) {
      setStatus('error');
      setMessage(err?.message || 'Verification code is invalid or expired.');
    }
  };

  useEffect(() => {
    if (tokenFromUrl) {
      verifyWithToken(tokenFromUrl);
    }
  }, [tokenFromUrl]);

  const handleResend = async () => {
    const targetEmail = (emailInput || user?.email || '').trim();
    if (!targetEmail) {
      setMessage('Please enter your registered email address first.');
      return;
    }
    setResending(true);
    setMessage(null);
    try {
      const res = await apiRequest<{ message: string }>(
        '/api/auth/resend-verification',
        { method: 'POST', body: { email: targetEmail } }
      );
      setMessage(res.message);
      setStatus('pending');
    } catch (err: any) {
      setStatus('error');
      setMessage(err?.message || 'Could not resend verification email.');
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthShell
      title="Email Verification"
      subtitle="Verify your email address with the 6-digit code or link sent to your inbox."
    >
      {status === 'verified' ? (
        <div className="space-y-5">
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">Email Verified Successfully</div>
              <p className="mt-1 text-emerald-800">{message || 'Your account is active and verified.'}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="w-full py-2.5 rounded-lg text-sm font-semibold text-white bg-[#064E3B] hover:bg-[#065F46]"
          >
            Continue to Homepage
          </button>
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="w-full py-2.5 rounded-lg text-sm font-semibold text-[#064E3B] border border-slate-200 hover:bg-slate-50"
          >
            Open Traveler Dashboard
          </button>
        </div>
      ) : !emailVerificationRequired && !tokenFromUrl ? (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-700">
            Email verification is disabled in local development (<code className="font-mono text-xs">EMAIL_VERIFICATION_ENABLED=false</code>). You can continue directly without entering a verification code.
          </div>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="w-full py-2.5 rounded-lg text-sm font-semibold text-white bg-[#064E3B] hover:bg-[#065F46]"
          >
            Continue to Homepage
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-700 flex items-start gap-3">
            {status === 'error' ? (
              <ShieldAlert className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            ) : (
              <MailCheck className="w-5 h-5 text-[#064E3B] shrink-0 mt-0.5" />
            )}
            <div className="space-y-1">
              <div className="font-semibold text-slate-900">
                {status === 'verifying'
                  ? 'Validating verification code...'
                  : status === 'error'
                  ? 'Verification Failed'
                  : 'Verification Pending'}
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {message ||
                  `Enter the 6-digit verification code sent to ${
                    user?.email || 'your email address'
                  } or click the verification link in your email.`}
              </p>
            </div>
          </div>

          <form onSubmit={verifyWithCode} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Registered Email Address
              </label>
              <input
                type="email"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="you@gmail.com"
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                6-Digit Verification Code
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
                className="w-full px-3.5 py-2 text-sm font-mono tracking-widest border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
              />
            </div>
            <button
              type="submit"
              disabled={status === 'verifying'}
              className="w-full py-2.5 rounded-lg text-sm font-semibold text-white bg-[#064E3B] hover:bg-[#065F46] disabled:opacity-50"
            >
              {status === 'verifying' ? 'Verifying...' : 'Verify Email Code'}
            </button>
          </form>

          <div className="pt-2 border-t border-slate-100">
            <button
              type="button"
              disabled={resending}
              onClick={handleResend}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-semibold text-[#064E3B] border border-slate-200 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${resending ? 'animate-spin' : ''}`} />
              <span>{resending ? 'Sending...' : 'Resend Verification Code'}</span>
            </button>
          </div>
        </div>
      )}
    </AuthShell>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ message: string }>(
        '/api/auth/forgot-password',
        { method: 'POST', body: { email } }
      );
      setMessage(res.message);
    } catch (err: any) {
      setError(err?.message || 'Unable to process request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Forgot Password"
      subtitle="Enter your registered email address to receive a single-use password reset link."
    >
      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
          {error}
        </div>
      )}
      {message && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">
          <p>{message}</p>
        </div>
      )}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">Email Address</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
          />
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="w-full py-2.5 rounded-lg text-sm font-semibold text-white bg-[#064E3B] hover:bg-[#065F46] disabled:opacity-50"
        >
          {submitting ? 'Sending...' : 'Request Password Reset'}
        </button>
      </form>
      <div className="text-center text-xs text-slate-600">
        <Link to="/login" className="font-semibold text-[#064E3B] hover:underline">
          Back to Sign In
        </Link>
      </div>
    </AuthShell>
  );
}

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token') || '';
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: { token, newPassword },
      });
      setSuccess(res.message);
    } catch (err: any) {
      setError(err?.message || 'Reset failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Set a New Password"
      subtitle="Choose a strong new password. All existing sessions will be revoked upon reset."
    >
      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
          {error}
        </div>
      )}
      {success ? (
        <div className="space-y-4">
          <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">
            {success}
          </div>
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="w-full py-2.5 rounded-lg text-sm font-semibold text-white bg-[#064E3B]"
          >
            Go to Sign In
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">New Password</label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Confirm New Password</label>
            <input
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
            />
          </div>
          <button
            type="submit"
            disabled={submitting || !token}
            className="w-full py-2.5 rounded-lg text-sm font-semibold text-white bg-[#064E3B] hover:bg-[#065F46] disabled:opacity-50"
          >
            {submitting ? 'Updating...' : 'Reset Password'}
          </button>
        </form>
      )}
    </AuthShell>
  );
}
