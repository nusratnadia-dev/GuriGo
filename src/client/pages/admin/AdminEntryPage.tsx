import { ShieldCheck } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiRequest } from '../../lib/api.ts';

export function AdminEntryPage() {
  const { user, login, claimSuperAdmin } = useAuth();
  const navigate = useNavigate();

  const [checking, setChecking] = useState(true);
  const [hasSuperAdmin, setHasSuperAdmin] = useState(true);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    async function check() {
      try {
        const res = await apiRequest<{ hasSuperAdmin: boolean }>('/api/auth/bootstrap-status');
        setHasSuperAdmin(res.hasSuperAdmin);
      } catch {
        setHasSuperAdmin(true);
      } finally {
        setChecking(false);
      }
    }
    check();
  }, []);

  if (user && (user.role === 'ADMIN' || user.role === 'SUPER_ADMIN')) {
    return <Navigate to="/admin/dashboard" replace />;
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const { user: loggedIn } = await login(email, password);
      if (loggedIn.role !== 'ADMIN' && loggedIn.role !== 'SUPER_ADMIN') {
        setError('This account does not have administrative access.');
        return;
      }
      navigate('/admin/dashboard');
    } catch (err: any) {
      setError(err?.message || 'Admin sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await claimSuperAdmin({ fullName, email, password });
      navigate('/admin/dashboard');
    } catch (err: any) {
      setError(err?.message || 'Unable to create initial Super Admin.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#032B21] flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-2xl p-8 space-y-6 shadow-xl">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#064E3B]">
            <ShieldCheck className="w-4 h-4" />
            <span>GhuriGo Administration</span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            {checking
              ? 'Loading Admin Portal...'
              : hasSuperAdmin
              ? 'Administrator Sign In'
              : 'Initial Super Admin Setup'}
          </h1>
          <p className="text-sm text-slate-600">
            {checking
              ? 'Checking Super Admin configuration.'
              : hasSuperAdmin
              ? 'Sign in with an authorized Administrator or Super Admin account.'
              : 'No Super Admin exists yet. Create your first Super Admin account now—this one-time form locks permanently once claimed.'}
          </p>
        </div>

        {error && (
          <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
            {error}
          </div>
        )}

        {!checking && !hasSuperAdmin ? (
          <form onSubmit={handleClaim} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Super Admin Full Name
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Md. Tanvir Ahmed"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Super Admin Email (Gmail supported)
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@gmail.com"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Strong Password (min 8 characters)
              </label>
              <input
                type="password"
                required
                minLength={8}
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
              {submitting ? 'Configuring Super Admin...' : 'Claim Super Admin & Enter Panel'}
            </button>
          </form>
        ) : !checking ? (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Admin Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Password</label>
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
              {submitting ? 'Verifying...' : 'Sign In to Admin Panel'}
            </button>
          </form>
        ) : null}

        <div className="pt-3 border-t border-slate-100 text-center text-xs text-slate-500">
          <Link to="/" className="hover:text-[#064E3B] font-medium">
            ← Return to GhuriGo Public Website
          </Link>
        </div>
      </div>
    </div>
  );
}
