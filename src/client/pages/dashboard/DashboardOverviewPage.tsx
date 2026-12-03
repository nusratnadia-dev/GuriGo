import { ArrowRight, Bookmark, CalendarCheck, Compass, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { DemoBookingRecord, TripRecord } from '../../../shared/types.ts';
import { DashboardLayout } from '../../components/DashboardLayout.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiRequest, formatBDT } from '../../lib/api.ts';

interface DashboardSummary {
  stats: {
    totalTrips: number;
    savedTrips: number;
    totalBookings: number;
  };
  recentTrips: TripRecord[];
  upcomingTrips: TripRecord[];
  recentBookings: DemoBookingRecord[];
}

export function DashboardOverviewPage() {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const res = await apiRequest<DashboardSummary>('/api/user/dashboard');
        if (active) setData(res);
      } catch (err: any) {
        if (active) setError(err?.message || 'Unable to load dashboard.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <DashboardLayout title="Overview">
      <div className="space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
              Welcome back, {user?.fullName}
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Manage your Bangladesh domestic travel plans, compare BDT estimates, and track your bookings.
            </p>
          </div>
          <Link
            to="/dashboard/plan-trip"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#064E3B] hover:bg-[#065F46] whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Plan New Trip</span>
          </Link>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-28 rounded-xl bg-white border border-slate-200 animate-pulse" />
            ))}
          </div>
        ) : (
          <>
            {/* KPI Row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
                <div className="text-xs font-medium text-slate-500 flex items-center justify-between">
                  <span>Total Planned Trips</span>
                  <Compass className="w-4 h-4 text-[#059669]" />
                </div>
                <div className="font-mono text-3xl font-bold text-slate-900 tabular-nums">
                  {data?.stats.totalTrips ?? 0}
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
                <div className="text-xs font-medium text-slate-500 flex items-center justify-between">
                  <span>Saved & Draft Plans</span>
                  <Bookmark className="w-4 h-4 text-[#059669]" />
                </div>
                <div className="font-mono text-3xl font-bold text-slate-900 tabular-nums">
                  {data?.stats.savedTrips ?? 0}
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
                <div className="text-xs font-medium text-slate-500 flex items-center justify-between">
                  <span>Bookings</span>
                  <CalendarCheck className="w-4 h-4 text-[#059669]" />
                </div>
                <div className="font-mono text-3xl font-bold text-slate-900 tabular-nums">
                  {data?.stats.totalBookings ?? 0}
                </div>
              </div>
            </div>

            {/* Recent & Upcoming Trips */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <section className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-slate-900">Upcoming Trips</h2>
                  <Link
                    to="/dashboard/my-trips"
                    className="text-xs font-semibold text-[#064E3B] hover:underline"
                  >
                    My Trips
                  </Link>
                </div>

                {!data?.upcomingTrips.length ? (
                  <div className="py-6 text-center space-y-2">
                    <p className="text-sm text-slate-500">No upcoming departure dates scheduled.</p>
                    <Link
                      to="/dashboard/plan-trip"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#064E3B] hover:underline"
                    >
                      <span>Plan an upcoming trip</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {data.upcomingTrips.map((trip) => (
                      <Link
                        key={trip.id}
                        to={`/dashboard/my-trips/${trip.id}`}
                        className="py-3 flex items-center justify-between gap-4 hover:bg-slate-50/70 -mx-2 px-2 rounded-lg transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 truncate">
                            {trip.sourceLocation} → {trip.destinationName}
                          </div>
                          <div className="text-xs text-slate-500 tabular-nums mt-0.5">
                            Departs {trip.departureDate} · {trip.travelers} traveler
                            {trip.travelers > 1 ? 's' : ''} · {trip.status}
                          </div>
                        </div>
                        <div className="font-mono text-sm font-bold text-slate-900 tabular-nums shrink-0">
                          {formatBDT(trip.totalBudget)}
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </section>

              <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-slate-900">Recent Trips</h2>
                  <Link
                    to="/dashboard/my-trips"
                    className="text-xs font-semibold text-[#064E3B] hover:underline"
                  >
                    View All
                  </Link>
                </div>

                {!data?.recentTrips.length ? (
                  <div className="py-8 text-center space-y-3">
                    <p className="text-sm text-slate-500">You haven’t saved any travel plans yet.</p>
                    <Link
                      to="/dashboard/plan-trip"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#064E3B] hover:underline"
                    >
                      <span>Create your first trip plan</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {data.recentTrips.map((trip) => (
                      <Link
                        key={trip.id}
                        to={`/dashboard/my-trips/${trip.id}`}
                        className="py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50/70 -mx-2 px-2 rounded-lg transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 truncate">
                            {trip.sourceLocation} → {trip.destinationName}
                          </div>
                          <div className="text-xs text-slate-500 tabular-nums mt-0.5">
                            {trip.departureDate}
                            {trip.returnDate ? ` to ${trip.returnDate}` : ''} · {trip.travelers} traveler
                            {trip.travelers > 1 ? 's' : ''} · {trip.status}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                            {formatBDT(trip.totalBudget)}
                          </div>
                          <div className="text-[11px] text-slate-500 tabular-nums">
                            {formatBDT(trip.costPerPerson)} / person
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </section>

              <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-slate-900">Recent Bookings</h2>
                  <Link
                    to="/dashboard/my-bookings"
                    className="text-xs font-semibold text-[#064E3B] hover:underline"
                  >
                    View All
                  </Link>
                </div>

                {!data?.recentBookings.length ? (
                  <div className="py-8 text-center space-y-2">
                    <p className="text-sm text-slate-500">No bookings created yet.</p>
                    <p className="text-xs text-slate-400">
                      Save a trip with transport and hotel rooms, then continue to booking and payment.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {data.recentBookings.map((b) => (
                      <Link
                        key={b.id}
                        to={`/dashboard/my-bookings/${b.id}`}
                        className="py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50/70 -mx-2 px-2 rounded-lg transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="font-mono text-xs font-semibold text-[#064E3B]">
                            {b.bookingRef}
                          </div>
                          <div className="text-sm font-semibold text-slate-900 truncate mt-0.5">
                            {b.sourceLocation} → {b.destinationName}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {b.departureDate} · {b.status.replace('_', ' ')} · {b.paymentStatus}
                          </div>
                        </div>
                        <div className="font-mono text-sm font-bold text-slate-900 tabular-nums shrink-0">
                          {formatBDT(b.totalCost)}
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
