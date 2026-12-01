import { ArrowLeft, CheckCircle2, Clock, CreditCard, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { BookingRecord, PaymentStatus } from '../../../shared/types.ts';
import { DashboardLayout } from '../../components/DashboardLayout.tsx';
import { apiRequest, formatBDT } from '../../lib/api.ts';

function getPaymentBadgeStyle(status: PaymentStatus): string {
  switch (status) {
    case 'PAID':
      return 'bg-emerald-100 text-emerald-800';
    case 'PROCESSING':
      return 'bg-blue-100 text-blue-800';
    case 'FAILED':
      return 'bg-red-100 text-red-800';
    case 'CANCELLED':
    case 'EXPIRED':
      return 'bg-slate-200 text-slate-700';
    case 'REFUNDED':
      return 'bg-purple-100 text-purple-800';
    default:
      return 'bg-amber-100 text-amber-900';
  }
}

function formatPaymentMethod(method: BookingRecord['paymentMethod']): string {
  if (method === 'BKASH') return 'bKash';
  if (method === 'NAGAD') return 'Nagad';
  if (method === 'CARD') return 'Card';
  return 'Not selected';
}

export function MyBookingsPage() {
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const res = await apiRequest<{ items: BookingRecord[] }>('/api/user/bookings');
        setBookings(res.items || []);
      } catch (err: any) {
        setError(err?.message || 'Unable to load bookings.');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  return (
    <DashboardLayout title="My Bookings">
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">My Bookings</h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Track your travel bookings, payment statuses, and confirmed reservations.
            </p>
          </div>
          <Link
            to="/dashboard/plan-trip"
            className="inline-flex items-center justify-center px-4 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#064E3B] hover:bg-[#065F46] whitespace-nowrap"
          >
            Plan a Trip
          </Link>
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
          <div className="bg-white border border-slate-200 rounded-xl p-10 sm:p-12 text-center space-y-3">
            <h2 className="text-lg font-bold text-slate-900">No Bookings Yet</h2>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              Plan a trip with transport and hotel room selections, then continue to booking and payment to confirm your trip.
            </p>
            <Link
              to="/dashboard/plan-trip"
              className="inline-block px-5 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#064E3B]"
            >
              Plan a Trip
            </Link>
          </div>
        ) : (
          <>
            {/* Mobile / Tablet Card View */}
            <div className="space-y-4 md:hidden">
              {bookings.map((b) => {
                const needsPayment =
                  b.status !== 'CANCELLED' && b.status !== 'CONFIRMED' && b.paymentStatus !== 'PAID';
                return (
                  <div key={b.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-mono text-xs font-bold text-[#064E3B]">{b.bookingRef}</div>
                        <div className="text-base font-bold text-slate-900 mt-0.5">
                          {b.sourceLocation} → {b.destinationName}
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${getPaymentBadgeStyle(
                          b.paymentStatus
                        )}`}
                      >
                        {b.paymentStatus}
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 space-y-1">
                      <div className="tabular-nums">
                        Dates: {b.departureDate}
                        {b.returnDate ? ` to ${b.returnDate}` : ' (One-Way)'} · {b.travelers} traveler
                        {b.travelers > 1 ? 's' : ''}
                      </div>
                      <div className="truncate">
                        {b.transportSummary} · {b.hotelSummary}
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        <span>
                          Method: <strong>{formatPaymentMethod(b.paymentMethod)}</strong> · Booking:{' '}
                          <strong>{b.status.replace('_', ' ')}</strong>
                        </span>
                        <span className="font-mono text-sm font-extrabold text-slate-900 tabular-nums">
                          {formatBDT(b.totalCost)}
                        </span>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-2">
                      <Link
                        to={`/dashboard/my-bookings/${b.id}`}
                        className="flex-1 text-center px-3 py-2 rounded-lg text-xs font-semibold text-slate-700 border border-slate-200 hover:bg-slate-50"
                      >
                        View Details
                      </Link>
                      {needsPayment && (
                        <Link
                          to={`/dashboard/checkout/${b.id}`}
                          className="flex-1 text-center px-3 py-2 rounded-lg text-xs font-semibold text-white bg-[#064E3B] hover:bg-[#065F46]"
                        >
                          Pay Now
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table View */}
            <div className="hidden md:block bg-white border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Reference</th>
                    <th className="py-3 px-4 font-semibold">Route &amp; Dates</th>
                    <th className="py-3 px-4 font-semibold">Selected Services</th>
                    <th className="py-3 px-4 font-semibold text-right">Total</th>
                    <th className="py-3 px-4 font-semibold">Payment</th>
                    <th className="py-3 px-4 font-semibold">Booking Status</th>
                    <th className="py-3 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {bookings.map((b) => {
                    const needsPayment =
                      b.status !== 'CANCELLED' && b.status !== 'CONFIRMED' && b.paymentStatus !== 'PAID';
                    return (
                      <tr key={b.id} className="hover:bg-slate-50/60">
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="font-mono text-xs font-semibold text-[#064E3B]">
                            {b.bookingRef}
                          </div>
                          <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                            {new Date(b.createdAt).toLocaleDateString()}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="font-medium text-slate-900">
                            {b.sourceLocation} → {b.destinationName}
                          </div>
                          <div className="font-mono text-xs text-slate-500 tabular-nums mt-0.5">
                            {b.departureDate}
                            {b.returnDate ? ` → ${b.returnDate}` : ''} · {b.travelers}p
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600 max-w-xs truncate">
                          {b.transportSummary} · {b.hotelSummary}
                        </td>
                        <td className="py-3.5 px-4 font-mono font-bold text-slate-900 tabular-nums text-right whitespace-nowrap">
                          {formatBDT(b.totalCost)}
                        </td>
                        <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full font-semibold ${getPaymentBadgeStyle(
                              b.paymentStatus
                            )}`}
                          >
                            {b.paymentStatus}
                          </span>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {formatPaymentMethod(b.paymentMethod)}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs font-semibold whitespace-nowrap">
                          <span
                            className={
                              b.status === 'CONFIRMED'
                                ? 'text-emerald-700'
                                : b.status === 'FAILED'
                                ? 'text-red-700'
                                : b.status === 'CANCELLED'
                                ? 'text-slate-500'
                                : 'text-amber-700'
                            }
                          >
                            {b.status.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-3">
                          {needsPayment && (
                            <Link
                              to={`/dashboard/checkout/${b.id}`}
                              className="inline-block px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#064E3B] hover:bg-[#065F46]"
                            >
                              Pay Now
                            </Link>
                          )}
                          <Link
                            to={`/dashboard/my-bookings/${b.id}`}
                            className="text-xs font-semibold text-[#064E3B] hover:underline"
                          >
                            Details
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}

export function BookingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [booking, setBooking] = useState<BookingRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const res = await apiRequest<{ booking: BookingRecord }>(`/api/user/bookings/${id}`);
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
      setError(err?.message || 'Could not cancel booking.');
    } finally {
      setCancelling(false);
    }
  };

  const canPay =
    booking &&
    booking.status !== 'CANCELLED' &&
    booking.status !== 'CONFIRMED' &&
    booking.paymentStatus !== 'PAID';

  return (
    <DashboardLayout title="Booking Summary">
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
            {error || 'Booking not found.'}
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="bg-[#064E3B] text-white px-5 sm:px-8 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {booking.status === 'CONFIRMED' ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0" />
                ) : booking.status === 'FAILED' || booking.status === 'CANCELLED' ? (
                  <XCircle className="w-5 h-5 text-amber-300 shrink-0" />
                ) : (
                  <Clock className="w-5 h-5 text-amber-300 shrink-0" />
                )}
                <div>
                  <div className="text-xs font-semibold tracking-wide text-emerald-200">
                    BOOKING {booking.status.replace('_', ' ')} · PAYMENT {booking.paymentStatus}
                  </div>
                  <div className="font-mono text-xl font-bold mt-0.5">{booking.bookingRef}</div>
                </div>
              </div>
              <div className="text-xs text-emerald-100 tabular-nums">
                Created {new Date(booking.createdAt).toLocaleDateString()}
              </div>
            </div>

            <div className="p-5 sm:p-8 space-y-6">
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
                  <dt className="text-xs text-slate-500">Selected Transport</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">{booking.transportSummary}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Travelers</dt>
                  <dd className="font-medium text-slate-900 mt-0.5 tabular-nums">
                    {booking.travelers} traveler{booking.travelers > 1 ? 's' : ''} ({booking.tripType.replace('_', ' ')})
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Selected Hotel</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">{booking.hotelSummary}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Room Configuration</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">
                    {booking.numRooms} room{booking.numRooms > 1 ? 's' : ''} × {booking.roomSummary} ({booking.nights}{' '}
                    night{booking.nights === 1 ? '' : 's'})
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Payment Method</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">
                    {formatPaymentMethod(booking.paymentMethod)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Payment Status</dt>
                  <dd className="mt-0.5">
                    <span
                      className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${getPaymentBadgeStyle(
                        booking.paymentStatus
                      )}`}
                    >
                      {booking.paymentStatus}
                    </span>
                  </dd>
                </div>
              </dl>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-5 border-t border-slate-100">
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
                  <div className="text-xs text-emerald-900 font-medium">Total Payable</div>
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

              <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-end gap-3">
                {canPay && (
                  <Link
                    to={`/dashboard/checkout/${booking.id}`}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-semibold text-white bg-[#064E3B] hover:bg-[#065F46]"
                  >
                    <CreditCard className="w-4 h-4" />
                    <span>Proceed to Payment ({formatBDT(booking.totalCost)})</span>
                  </Link>
                )}
                {booking.status !== 'CANCELLED' && (
                  <button
                    type="button"
                    disabled={cancelling}
                    onClick={handleCancel}
                    className="px-4 py-2.5 rounded-lg text-xs font-semibold text-red-700 border border-red-200 hover:bg-red-50 disabled:opacity-50"
                  >
                    {cancelling ? 'Cancelling...' : 'Cancel Booking'}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
