import { ArrowLeft, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { DemoBookingRecord, PublicUser } from '../../../shared/types.ts';
import { AdminLayout } from '../../components/AdminLayout.tsx';
import { apiRequest, formatBDT } from '../../lib/api.ts';

// ============================================================================
// USERS MANAGEMENT
// ============================================================================
export function AdminUsersPage() {
  const [users, setUsers] = useState<Array<PublicUser & { tripCount: number; bookingCount: number }>>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [verified, setVerified] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadUsers = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: '15',
        verified,
        status,
      });
      if (search.trim()) params.set('search', search.trim());
      const res = await apiRequest<{ items: any[]; total: number }>(`/api/admin/users?${params}`);
      setUsers(res.items || []);
      setTotal(res.total || 0);
    } catch (err: any) {
      setError(err?.message || 'Unable to load users.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, [search, verified, status, page]);

  const toggleStatus = async (u: PublicUser) => {
    const next = u.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    try {
      await apiRequest(`/api/admin/users/${u.id}/status`, {
        method: 'PATCH',
        body: { status: next },
      });
      loadUsers();
    } catch (err: any) {
      setError(err?.message || 'Unable to update status.');
    }
  };

  return (
    <AdminLayout title="Users">
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">User Management</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Search accounts, inspect verification status, review travel history, and suspend or reactivate accounts.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row gap-3 md:items-center justify-between">
          <div className="relative max-w-sm w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
              placeholder="Search name or email..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              value={verified}
              onChange={(e) => {
                setPage(1);
                setVerified(e.target.value);
              }}
              className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white"
            >
              <option value="ALL">All Verification States</option>
              <option value="1">Verified Email</option>
              <option value="0">Unverified Email</option>
            </select>
            <select
              value={status}
              onChange={(e) => {
                setPage(1);
                setStatus(e.target.value);
              }}
              className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white"
            >
              <option value="ALL">All Account Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="SUSPENDED">Suspended</option>
            </select>
          </div>
        </div>

        {error && (
          <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
            {error}
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-xs text-slate-500">
              <tr>
                <th className="py-3 px-4 font-semibold">User</th>
                <th className="py-3 px-4 font-semibold">Role</th>
                <th className="py-3 px-4 font-semibold">Email Status</th>
                <th className="py-3 px-4 font-semibold">Account</th>
                <th className="py-3 px-4 font-semibold text-right">Trips / Bookings</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500 text-xs">
                    Loading users...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500 text-xs">
                    No users matched the current filter.
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{u.fullName}</div>
                      <div className="text-xs text-slate-500">{u.email}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-700">{u.role}</td>
                    <td className="py-3 px-4 text-xs font-semibold">
                      <span className={u.emailVerified ? 'text-emerald-700' : 'text-amber-700'}>
                        {u.emailVerified ? 'Verified' : 'Unverified'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold">
                      <span className={u.status === 'ACTIVE' ? 'text-emerald-700' : 'text-red-700'}>
                        {u.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-right tabular-nums">
                      {u.tripCount} / {u.bookingCount}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-3 text-xs">
                      <Link to={`/admin/users/${u.id}`} className="font-semibold text-[#064E3B] hover:underline">
                        Details
                      </Link>
                      {u.role !== 'SUPER_ADMIN' && (
                        <button
                          type="button"
                          onClick={() => toggleStatus(u)}
                          className={`font-semibold ${
                            u.status === 'ACTIVE' ? 'text-red-700 hover:underline' : 'text-emerald-700 hover:underline'
                          }`}
                        >
                          {u.status === 'ACTIVE' ? 'Suspend' : 'Reactivate'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-600">
          <span className="tabular-nums">Total: {total} users</span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-3 py-1.5 rounded border border-slate-200 bg-white disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page * 15 >= total}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1.5 rounded border border-slate-200 bg-white disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}

export function AdminUserDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<{ user: PublicUser; trips: any[]; bookings: any[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const res = await apiRequest<any>(`/api/admin/users/${id}`);
        setData(res);
      } catch (err: any) {
        setError(err?.message || 'Unable to load user detail.');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [id]);

  return (
    <AdminLayout title="User Details">
      <div className="space-y-6">
        <Link
          to="/admin/users"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#064E3B]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Users</span>
        </Link>

        {loading ? (
          <div className="h-52 rounded-xl bg-white border border-slate-200 animate-pulse" />
        ) : error || !data ? (
          <div className="p-6 rounded-xl bg-white border border-slate-200 text-sm text-red-700">
            {error || 'User not found.'}
          </div>
        ) : (
          <>
            <div className="bg-white border border-slate-200 rounded-xl p-6 grid grid-cols-1 md:grid-cols-3 gap-6">
              <div>
                <h1 className="text-xl font-bold text-slate-900">{data.user.fullName}</h1>
                <div className="text-sm text-slate-600 mt-0.5">{data.user.email}</div>
                <div className="text-xs text-slate-500 mt-2">
                  Role: <span className="font-mono">{data.user.role}</span> · Status: {data.user.status}
                </div>
              </div>
              <div className="text-xs text-slate-600 space-y-1.5">
                <div>Email Verification: <strong>{data.user.emailVerified ? 'Verified' : 'Pending'}</strong></div>
                <div>Home City: {data.user.homeCity || 'Not set'}</div>
                <div>Phone: {data.user.phone || 'Not set'}</div>
                <div>Registered: {new Date(data.user.createdAt).toLocaleDateString()}</div>
              </div>
              <div className="flex gap-4 items-center md:justify-end">
                <div className="p-3.5 rounded-lg bg-[#F8FAF9] border border-slate-200 text-center min-w-[96px]">
                  <div className="font-mono text-xl font-bold text-slate-900">{data.trips.length}</div>
                  <div className="text-[11px] text-slate-500">Trips</div>
                </div>
                <div className="p-3.5 rounded-lg bg-[#F8FAF9] border border-slate-200 text-center min-w-[96px]">
                  <div className="font-mono text-xl font-bold text-slate-900">{data.bookings.length}</div>
                  <div className="text-[11px] text-slate-500">Bookings</div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <h2 className="text-sm font-bold text-slate-900">Travel Plans History</h2>
                {data.trips.length === 0 ? (
                  <p className="text-xs text-slate-500">No travel plans recorded for this user.</p>
                ) : (
                  <div className="divide-y divide-slate-100 text-xs">
                    {data.trips.map((t) => (
                      <div key={t.id} className="py-2.5 flex justify-between gap-2">
                        <div>
                          <div className="font-semibold text-slate-900">
                            {t.sourceLocation} → {t.destinationName}
                          </div>
                          <div className="text-slate-500">
                            {t.departureDate} · {t.travelers} travelers · {t.status}
                          </div>
                        </div>
                        <div className="font-mono font-bold text-slate-900 tabular-nums">
                          {formatBDT(t.totalBudget)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <h2 className="text-sm font-bold text-slate-900">Booking History</h2>
                {data.bookings.length === 0 ? (
                  <p className="text-xs text-slate-500">No bookings recorded for this user.</p>
                ) : (
                  <div className="divide-y divide-slate-100 text-xs">
                    {data.bookings.map((b) => (
                      <div key={b.id} className="py-2.5 flex justify-between gap-2">
                        <div>
                          <div className="font-mono font-semibold text-[#064E3B]">{b.bookingRef}</div>
                          <div className="text-slate-500">
                            {b.sourceLocation} → {b.destinationName} · {b.status}
                          </div>
                        </div>
                        <div className="font-mono font-bold text-slate-900 tabular-nums">
                          {formatBDT(b.totalCost)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </AdminLayout>
  );
}

// ============================================================================
// TRIPS MANAGEMENT
// ============================================================================
export function AdminTripsPage() {
  const [trips, setTrips] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('ALL');
  const [selected, setSelected] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const params = new URLSearchParams({ status });
        if (search.trim()) params.set('search', search.trim());
        const res = await apiRequest<{ items: any[] }>(`/api/admin/trips?${params}`);
        setTrips(res.items || []);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [search, status]);

  return (
    <AdminLayout title="Trips">
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">All User Trips</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Inspect domestic travel plans, selected transports, rooms, owners, and server-validated BDT estimates.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row gap-3 justify-between">
          <div className="relative max-w-sm w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search user, source, or destination..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">All Statuses</option>
            <option value="SAVED">Saved</option>
            <option value="DRAFT">Draft</option>
            <option value="BOOKED">Booked</option>
          </select>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-xs text-slate-500">
              <tr>
                <th className="py-3 px-4 font-semibold">Route</th>
                <th className="py-3 px-4 font-semibold">Traveler Owner</th>
                <th className="py-3 px-4 font-semibold">Dates</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Est. Budget</th>
                <th className="py-3 px-4 font-semibold text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-slate-500">Loading trips...</td>
                </tr>
              ) : trips.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-slate-500">No trips found.</td>
                </tr>
              ) : (
                trips.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4 font-semibold text-slate-900">
                      {t.sourceLocation} → {t.destinationName}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <div className="font-medium text-slate-900">{t.userName}</div>
                      <div className="text-slate-500">{t.userEmail}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 tabular-nums">
                      {t.departureDate} ({t.nights}n · {t.travelers}p)
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold text-[#064E3B]">{t.status}</td>
                    <td className="py-3 px-4 font-mono font-bold text-slate-900 text-right tabular-nums">
                      {formatBDT(t.totalBudget)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setSelected(t)}
                        className="text-xs font-semibold text-[#064E3B] hover:underline"
                      >
                        Details
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {selected && (
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Trip #{selected.id}: {selected.sourceLocation} → {selected.destinationName}
              </h2>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="text-xs text-slate-500 hover:text-slate-900"
              >
                Close
              </button>
            </div>
            <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div><dt className="text-slate-500">Owner</dt><dd className="font-semibold mt-0.5">{selected.userName} ({selected.userEmail})</dd></div>
              <div><dt className="text-slate-500">Transport</dt><dd className="font-semibold mt-0.5">{selected.transportSummary}</dd></div>
              <div><dt className="text-slate-500">Hotel & Rooms</dt><dd className="font-semibold mt-0.5">{selected.hotelName} · {selected.numRooms} × {selected.roomTypeName}</dd></div>
              <div><dt className="text-slate-500">Transport Cost</dt><dd className="font-mono font-bold mt-0.5">{formatBDT(selected.transportCost)}</dd></div>
              <div><dt className="text-slate-500">Hotel Cost</dt><dd className="font-mono font-bold mt-0.5">{formatBDT(selected.hotelCost)}</dd></div>
              <div><dt className="text-slate-500">Total / Per Person</dt><dd className="font-mono font-bold text-[#064E3B] mt-0.5">{formatBDT(selected.totalBudget)} ({formatBDT(selected.costPerPerson)}/p)</dd></div>
            </dl>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}

// ============================================================================
// DEMO BOOKINGS MANAGEMENT
// ============================================================================
export function AdminBookingsPage() {
  const [bookings, setBookings] = useState<DemoBookingRecord[]>([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('ALL');
  const [selected, setSelected] = useState<DemoBookingRecord | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const params = new URLSearchParams({ status });
        if (search.trim()) params.set('search', search.trim());
        const res = await apiRequest<{ items: DemoBookingRecord[] }>(`/api/admin/bookings?${params}`);
        setBookings(res.items || []);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [search, status]);

  return (
    <AdminLayout title="Bookings">
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Bookings &amp; Payments</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Review traveler bookings, payment methods, payment verification states, and confirmation statuses.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row gap-3 justify-between">
          <div className="relative max-w-sm w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search booking ref, user, or destination..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">All Statuses</option>
            <option value="PENDING_PAYMENT">Pending Payment</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="FAILED">Failed</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-xs text-slate-500">
              <tr>
                <th className="py-3 px-4 font-semibold">Reference</th>
                <th className="py-3 px-4 font-semibold">Traveler</th>
                <th className="py-3 px-4 font-semibold">Route &amp; Date</th>
                <th className="py-3 px-4 font-semibold">Payment</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Total</th>
                <th className="py-3 px-4 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-xs text-slate-500">Loading bookings...</td>
                </tr>
              ) : bookings.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-xs text-slate-500">No bookings found.</td>
                </tr>
              ) : (
                bookings.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-[#064E3B] whitespace-nowrap">{b.bookingRef}</td>
                    <td className="py-3 px-4 text-xs">
                      <div className="font-semibold text-slate-900">{b.userName}</div>
                      <div className="text-slate-500">{b.userEmail}</div>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <div className="font-medium text-slate-900">{b.sourceLocation} → {b.destinationName}</div>
                      <div className="font-mono text-slate-500 tabular-nums">{b.departureDate}</div>
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      <div className="font-semibold text-slate-800">{b.paymentStatus || 'PENDING'}</div>
                      <div className="text-slate-500">{b.paymentMethod || '—'}</div>
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold whitespace-nowrap">{b.status.replace('_', ' ')}</td>
                    <td className="py-3 px-4 font-mono font-bold text-slate-900 text-right tabular-nums whitespace-nowrap">
                      {formatBDT(b.totalCost)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelected(b)}
                        className="text-xs font-semibold text-[#064E3B] hover:underline"
                      >
                        Details
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {selected && (
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900">
                {selected.bookingRef} — {selected.status.replace('_', ' ')} ({selected.paymentStatus})
              </h2>
              <button type="button" onClick={() => setSelected(null)} className="text-xs text-slate-500">
                Close
              </button>
            </div>
            <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div><dt className="text-slate-500">Transport</dt><dd className="font-semibold mt-0.5">{selected.transportSummary}</dd></div>
              <div><dt className="text-slate-500">Hotel</dt><dd className="font-semibold mt-0.5">{selected.hotelSummary}</dd></div>
              <div><dt className="text-slate-500">Room Config</dt><dd className="font-semibold mt-0.5">{selected.numRooms} × {selected.roomSummary} ({selected.nights}n)</dd></div>
              <div><dt className="text-slate-500">Travelers</dt><dd className="font-semibold mt-0.5">{selected.travelers} ({selected.tripType})</dd></div>
              <div><dt className="text-slate-500">Payment Method / Status</dt><dd className="font-semibold mt-0.5">{selected.paymentMethod || 'Not selected'} · {selected.paymentStatus}</dd></div>
              <div><dt className="text-slate-500">Total Amount</dt><dd className="font-mono font-bold text-[#064E3B] mt-0.5">{formatBDT(selected.totalCost)}</dd></div>
            </dl>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
