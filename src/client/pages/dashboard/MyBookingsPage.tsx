import { ArrowLeft, CheckCircle2, Info } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { DemoBookingRecord } from '../../../shared/types.ts';
import { DashboardLayout } from '../../components/DashboardLayout.tsx';
import { apiRequest, formatBDT } from '../../lib/api.ts';

export function MyBookingsPage() {
  const [bookings, setBookings] = useState<DemoBookingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const res = await apiRequest<{ items: DemoBookingRecord[] }>('/api/user/bookings');
        setBookings(res.items || []);
      } catch (err: any) {
        setError(err?.message || 'Unable to load demo bookings.');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  return (
    <DashboardLayout title="My Bookings">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">My Demo Bookings</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            All records below are internal demo bookings generated from sample estimates — not real reservations.
          </p>
        </div>

        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900 flex items-center gap-2.5">
          <Info className="w-4 h-4 shrink-0" />
          <span>DEMO BOOKING SYSTEM — NOT A REAL RESERVATION OR PAYMENT CONFIRMATION.</span>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
            {error}
          </div>
        )}

        {loading ? (
          <div className="space-y-3">
            {[1, 2].map((i) => (
              <div key={i} className="h-28 rounded-xl bg-white border border-slate-200 animate-pulse" />
            ))}
          </div>
        ) : bookings.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
            <h2 className="text-lg font-bold text-slate-900">No Demo Bookings Yet</h2>
            <p className="text-sm text-slate-600">
              Complete a trip plan with sample transport and hotel room selections to create a demo booking reference.
            </p>
            <Link
              to="/dashboard/plan-trip"
              className="inline-block px-5 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#064E3B]"
            >
              Plan a Trip
            </Link>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                <tr>
                  <th className="py-3 px-4 font-semibold">Reference</th>
                  <th className="py-3 px-4 font-semibold">Route</th>
                  <th className="py-3 px-4 font-semibold">Travel Date</th>
                  <th className="py-3 px-4 font-semibold">Sample Transport & Hotel</th>
                  <th className="py-3 px-4 font-semibold text-right">Est. Total</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bookings.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/60">
                    <td className="py-3.5 px-4 font-mono text-xs font-semibold text-[#064E3B] whitespace-nowrap">
                      {b.bookingRef}
                    </td>
                    <td className="py-3.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                      {b.sourceLocation} → {b.destinationName}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {b.departureDate}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 max-w-xs truncate">
                      {b.transportSummary} · {b.hotelSummary}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-bold text-slate-900 tabular-nums text-right whitespace-nowrap">
                      {formatBDT(b.totalCost)}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-semibold">
                      <span className={b.status === 'CONFIRMED' ? 'text-emerald-700' : 'text-slate-500'}>
                        {b.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <Link
                        to={`/dashboard/my-bookings/${b.id}`}
                        className="text-xs font-semibold text-[#064E3B] hover:underline"
                      >
                        Open Summary
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}

export function BookingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [booking, setBooking] = useState<DemoBookingRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const res = await apiRequest<{ booking: DemoBookingRecord }>(`/api/user/bookings/${id}`);
        setBooking(res.booking);
      } catch (err: any) {
        setError(err?.message || 'Unable to load booking.');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [id]);

  const handleCancel = async () => {
    if (!booking) return;
    setCancelling(true);
    try {
      await apiRequest(`/api/user/bookings/${booking.id}/cancel`, { method: 'PATCH' });
      setBooking({ ...booking, status: 'CANCELLED' });
    } catch (err: any) {
      setError(err?.message || 'Could not cancel demo booking.');
    } finally {
      setCancelling(false);
    }
  };

  return (
    <DashboardLayout title="Demo Booking Summary">
      <div className="space-y-6">
        <Link
          to="/dashboard/my-bookings"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#064E3B]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to My Bookings</span>
        </Link>

        {loading ? (
          <div className="h-72 rounded-xl bg-white border border-slate-200 animate-pulse" />
        ) : error || !booking ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-sm text-red-700">
            {error || 'Demo booking not found.'}
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="bg-[#064E3B] text-white px-6 sm:px-8 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0" />
                <div>
                  <div className="text-xs font-semibold tracking-wide text-emerald-200">
                    DEMO BOOKING {booking.status} — NOT A REAL RESERVATION.
                  </div>
                  <div className="font-mono text-xl font-bold mt-0.5">{booking.bookingRef}</div>
                </div>
              </div>
              <div className="text-xs text-emerald-100 tabular-nums">
                Recorded {new Date(booking.createdAt).toLocaleDateString()}
              </div>
            </div>

            <div className="p-6 sm:p-8 space-y-6">
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-10 gap-y-4 text-sm">
                <div>
                  <dt className="text-xs text-slate-500">Route</dt>
                  <dd className="font-semibold text-slate-900 mt-0.5">
                    {booking.sourceLocation} → {booking.destinationName}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Travel Dates</dt>
                  <dd className="font-mono text-slate-900 mt-0.5 tabular-nums">
                    {booking.departureDate}
                    {booking.returnDate ? ` to ${booking.returnDate}` : ' (One-Way)'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Sample Transport</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">{booking.transportSummary}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Travelers</dt>
                  <dd className="font-medium text-slate-900 mt-0.5 tabular-nums">
                    {booking.travelers} traveler{booking.travelers > 1 ? 's' : ''} ({booking.tripType.replace('_', ' ')})
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Sample Hotel</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">{booking.hotelSummary}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Room Configuration</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">
                    {booking.numRooms} room{booking.numRooms > 1 ? 's' : ''} × {booking.roomSummary} ({booking.nights}{' '}
                    night{booking.nights === 1 ? '' : 's'})
                  </dd>
                </div>
              </dl>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 pt-5 border-t border-slate-100">
                <div className="p-4 rounded-lg bg-[#F8FAF9] border border-slate-200">
                  <div className="text-xs text-slate-500">Transport Cost</div>
                  <div className="font-mono text-base font-bold text-slate-900 tabular-nums mt-1">
                    {formatBDT(booking.transportCost)}
                  </div>
                </div>
                <div className="p-4 rounded-lg bg-[#F8FAF9] border border-slate-200">
                  <div className="text-xs text-slate-500">Hotel Cost</div>
                  <div className="font-mono text-base font-bold text-slate-900 tabular-nums mt-1">
                    {formatBDT(booking.hotelCost)}
                  </div>
                </div>
                <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200">
                  <div className="text-xs text-emerald-900 font-medium">Total Estimated Cost</div>
                  <div className="font-mono text-lg font-extrabold text-[#064E3B] tabular-nums mt-1">
                    {formatBDT(booking.totalCost)}
                  </div>
                </div>
                <div className="p-4 rounded-lg bg-[#F8FAF9] border border-slate-200">
                  <div className="text-xs text-slate-500">Per Person</div>
                  <div className="font-mono text-base font-bold text-slate-900 tabular-nums mt-1">
                    {formatBDT(booking.costPerPerson)}
                  </div>
                </div>
              </div>

              {booking.status === 'CONFIRMED' && (
                <div className="pt-4 border-t border-slate-100 flex justify-end">
                  <button
                    type="button"
                    disabled={cancelling}
                    onClick={handleCancel}
                    className="px-4 py-2 rounded-lg text-xs font-semibold text-red-700 border border-red-200 hover:bg-red-50 disabled:opacity-50"
                  >
                    {cancelling ? 'Cancelling...' : 'Cancel Demo Booking'}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
