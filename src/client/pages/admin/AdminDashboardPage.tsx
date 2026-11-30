import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AdminLayout } from '../../components/AdminLayout.tsx';
import { apiRequest, formatBDT } from '../../lib/api.ts';

interface AdminDashboardData {
  stats: {
    totalUsers: number;
    verifiedUsers: number;
    unverifiedUsers: number;
    totalTrips: number;
    savedTrips: number;
    totalBookings: number;
    totalDestinations: number;
    totalTransportOptions: number;
    totalHotels: number;
  };
  trends: Array<{ date: string; users: number; trips: number; bookings: number }>;
  popularDestinations: Array<{
    id: number;
    name: string;
    division: string;
    tripCount: number;
    bookingCount: number;
  }>;
  recentUsers: Array<{ id: number; fullName: string; email: string; emailVerified: boolean; role: string; createdAt: string }>;
  recentTrips: Array<{
    id: number;
    sourceLocation: string;
    destinationName: string;
    totalBudget: number;
    status: string;
    userName: string;
  }>;
  recentBookings: Array<{
    id: number;
    bookingRef: string;
    destinationName: string;
    totalCost: number;
    status: string;
    userName: string;
  }>;
}

export function AdminDashboardPage() {
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const res = await apiRequest<AdminDashboardData>('/api/admin/dashboard');
        setData(res);
      } catch (err: any) {
        setError(err?.message || 'Unable to load dashboard analytics.');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const statCards = data
    ? [
        { label: 'Total Users', value: data.stats.totalUsers, sub: `${data.stats.verifiedUsers} verified · ${data.stats.unverifiedUsers} unverified` },
        { label: 'Total Trips', value: data.stats.totalTrips, sub: `${data.stats.savedTrips} saved / draft` },
        { label: 'Demo Bookings', value: data.stats.totalBookings, sub: 'Internal sample bookings' },
        { label: 'Destinations', value: data.stats.totalDestinations, sub: 'Active Bangladesh locations' },
        { label: 'Sample Transports', value: data.stats.totalTransportOptions, sub: 'Bus, Train & Air routes' },
        { label: 'Sample Hotels', value: data.stats.totalHotels, sub: 'Destination hotel catalog' },
      ]
    : [];

  return (
    <AdminLayout title="Dashboard">
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
              Platform Overview
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Live database aggregates across users, trips, demo bookings, travel catalogs, and CMS records.
            </p>
          </div>
          <Link
            to="/admin/cms/pages"
            className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#064E3B] hover:bg-[#065F46] whitespace-nowrap"
          >
            Manage Homepage CMS
          </Link>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
            {error}
          </div>
        )}

        {loading || !data ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-24 rounded-xl bg-white border border-slate-200 animate-pulse" />
            ))}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {statCards.map((c) => (
                <div key={c.label} className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs font-medium text-slate-500">{c.label}</div>
                  <div className="font-mono text-2xl font-extrabold text-slate-900 tabular-nums mt-1">
                    {c.value}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">{c.sub}</div>
                </div>
              ))}
            </div>

            {/* Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <h2 className="text-sm font-bold text-slate-900">
                  7-Day Activity Trend (Users, Trips, Demo Bookings)
                </h2>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data.trends}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Line type="monotone" dataKey="users" name="New Users" stroke="#064E3B" strokeWidth={2} />
                      <Line type="monotone" dataKey="trips" name="Trips" stroke="#059669" strokeWidth={2} />
                      <Line type="monotone" dataKey="bookings" name="Bookings" stroke="#D97706" strokeWidth={2} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <h2 className="text-sm font-bold text-slate-900">
                  Destination Planning Volume
                </h2>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.popularDestinations}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey="tripCount" name="Trips" fill="#064E3B" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="bookingCount" name="Demo Bookings" fill="#10B981" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* Recent Activity Grids */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900">Recent Registrations</h2>
                  <Link to="/admin/users" className="text-xs font-semibold text-[#064E3B] hover:underline">
                    All Users
                  </Link>
                </div>
                <div className="divide-y divide-slate-100 text-xs">
                  {data.recentUsers.length === 0 ? (
                    <p className="py-4 text-slate-500">No users registered yet.</p>
                  ) : (
                    data.recentUsers.map((u) => (
                      <Link
                        key={u.id}
                        to={`/admin/users/${u.id}`}
                        className="py-2.5 flex items-center justify-between gap-2 hover:bg-slate-50 -mx-2 px-2 rounded"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">{u.fullName}</div>
                          <div className="text-slate-500 truncate">{u.email}</div>
                        </div>
                        <span className={u.emailVerified ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
                          {u.emailVerified ? 'Verified' : 'Pending'}
                        </span>
                      </Link>
                    ))
                  )}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900">Recent Trips</h2>
                  <Link to="/admin/trips" className="text-xs font-semibold text-[#064E3B] hover:underline">
                    All Trips
                  </Link>
                </div>
                <div className="divide-y divide-slate-100 text-xs">
                  {data.recentTrips.length === 0 ? (
                    <p className="py-4 text-slate-500">No trips saved yet.</p>
                  ) : (
                    data.recentTrips.map((t) => (
                      <div key={t.id} className="py-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">
                            {t.sourceLocation} → {t.destinationName}
                          </div>
                          <div className="text-slate-500 truncate">{t.userName} · {t.status}</div>
                        </div>
                        <div className="font-mono font-bold text-slate-900 tabular-nums shrink-0">
                          {formatBDT(t.totalBudget)}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900">Recent Demo Bookings</h2>
                  <Link to="/admin/bookings" className="text-xs font-semibold text-[#064E3B] hover:underline">
                    All Bookings
                  </Link>
                </div>
                <div className="divide-y divide-slate-100 text-xs">
                  {data.recentBookings.length === 0 ? (
                    <p className="py-4 text-slate-500">No demo bookings yet.</p>
                  ) : (
                    data.recentBookings.map((b) => (
                      <div key={b.id} className="py-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-mono font-semibold text-[#064E3B]">{b.bookingRef}</div>
                          <div className="text-slate-500 truncate">
                            {b.destinationName} · {b.userName}
                          </div>
                        </div>
                        <div className="font-mono font-bold text-slate-900 tabular-nums shrink-0">
                          {formatBDT(b.totalCost)}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </AdminLayout>
  );
}
