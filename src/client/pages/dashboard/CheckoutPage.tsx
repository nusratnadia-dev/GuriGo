import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Lock,
  ShieldCheck,
  Smartphone,
  Wallet,
  XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import type { BookingRecord, PaymentMethod } from '../../../shared/types.ts';
import { DashboardLayout } from '../../components/DashboardLayout.tsx';
import { ApiError, apiRequest, formatBDT } from '../../lib/api.ts';

interface PaymentMethodOption {
  method: PaymentMethod;
  label: string;
  subtitle: string;
  configured: boolean;
  provider: string | null;
  environment: 'sandbox' | 'live';
  missingEnvVars: string[];
}

export function CheckoutPage() {
  const { bookingId } = useParams<{ bookingId: string }>();
  const [searchParams] = useSearchParams();
  const paymentCallbackParam = searchParams.get('payment');

  const [booking, setBooking] = useState<BookingRecord | null>(null);
  const [methods, setMethods] = useState<PaymentMethodOption[]>([]);
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethod>('BKASH');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadStatus = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ booking: BookingRecord; methods: PaymentMethodOption[] }>(
        `/api/payments/bookings/${bookingId}/status`
      );
      setBooking(res.booking);
      setMethods(res.methods || []);
      if (res.booking.paymentMethod) {
        setSelectedMethod(res.booking.paymentMethod);
      } else {
        const firstConfigured = (res.methods || []).find((m) => m.configured);
        if (firstConfigured) setSelectedMethod(firstConfigured.method);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load booking checkout.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStatus();
  }, [bookingId]);

  const handlePayNow = async () => {
    if (!booking) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{
        tranId: string;
        redirectUrl: string;
        gatewayProvider: string;
      }>('/api/payments/initiate', {
        method: 'POST',
        body: {
          bookingId: booking.id,
          paymentMethod: selectedMethod,
        },
      });
      window.location.href = res.redirectUrl;
    } catch (err: any) {
      if (err instanceof ApiError && err.code === 'PAYMENT_GATEWAY_NOT_CONFIGURED') {
        setError(err.message);
      } else {
        setError(err?.message || 'Unable to start payment session.');
      }
      setSubmitting(false);
    }
  };

  const activeMethodObj = methods.find((m) => m.method === selectedMethod);
  const isPaid = booking?.status === 'CONFIRMED' && booking?.paymentStatus === 'PAID';
  const isCancelled = booking?.status === 'CANCELLED';

  return (
    <DashboardLayout title="Checkout & Payment">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/dashboard/my-bookings"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#064E3B] min-h-[36px]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to My Bookings</span>
          </Link>
          {booking && (
            <span className="font-mono text-xs font-semibold px-3 py-1 rounded-full bg-slate-100 text-slate-700">
              Ref: {booking.bookingRef}
            </span>
          )}
        </div>

        {paymentCallbackParam === 'paid' && isPaid && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">Payment Verified &amp; Booking Confirmed</div>
              <p className="text-xs mt-0.5">
                Your transaction has been verified server-side with the gateway and your booking is now confirmed.
              </p>
            </div>
          </div>
        )}

        {(paymentCallbackParam === 'failed' || booking?.paymentStatus === 'FAILED') && !isPaid && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-900 flex items-start gap-3">
            <XCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">Payment Was Not Completed</div>
              <p className="text-xs mt-0.5">
                {booking?.latestTransaction?.failureReason ||
                  'Your payment failed or could not be verified. You can choose a payment method below and retry.'}
              </p>
            </div>
          </div>
        )}

        {paymentCallbackParam === 'cancelled' && !isPaid && (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">Payment Cancelled</div>
              <p className="text-xs mt-0.5">
                You cancelled the payment session before completion. Your booking remains saved and you can pay whenever ready.
              </p>
            </div>
          </div>
        )}

        {error && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
            {error}
          </div>
        )}

        {loading ? (
          <div className="h-80 rounded-xl bg-white border border-slate-200 animate-pulse" />
        ) : !booking ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-sm text-red-700">
            Booking not found or access denied.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left: Booking Summary & Breakdown */}
            <div className="lg:col-span-7 space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100">
                  <div>
                    <div className="text-xs font-medium text-slate-500">Booking Summary</div>
                    <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-0.5">
                      {booking.sourceLocation} → {booking.destinationName}
                    </h1>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-bold ${
                      isPaid
                        ? 'bg-emerald-100 text-emerald-800'
                        : isCancelled
                        ? 'bg-slate-200 text-slate-700'
                        : booking.paymentStatus === 'FAILED'
                        ? 'bg-red-100 text-red-800'
                        : 'bg-amber-100 text-amber-900'
                    }`}
                  >
                    {booking.status.replace('_', ' ')}
                  </span>
                </div>

                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <div>
                    <dt className="text-xs text-slate-500">Travel Dates</dt>
                    <dd className="font-mono font-medium text-slate-900 tabular-nums mt-0.5">
                      {booking.departureDate}
                      {booking.returnDate ? ` to ${booking.returnDate}` : ' (One-Way)'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Travelers &amp; Stay</dt>
                    <dd className="font-medium text-slate-900 mt-0.5 tabular-nums">
                      {booking.travelers} traveler{booking.travelers > 1 ? 's' : ''} · {booking.nights} night
                      {booking.nights === 1 ? '' : 's'} ({booking.tripType.replace('_', ' ')})
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Selected Transport</dt>
                    <dd className="font-medium text-slate-900 mt-0.5">{booking.transportSummary}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Hotel &amp; Rooms</dt>
                    <dd className="font-medium text-slate-900 mt-0.5">
                      {booking.hotelSummary} · {booking.numRooms} × {booking.roomSummary}
                    </dd>
                  </div>
                </dl>

                <div className="pt-4 border-t border-slate-100 space-y-2.5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Transportation Subtotal</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {formatBDT(booking.transportCost)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Hotel Accommodation Subtotal</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {formatBDT(booking.hotelCost)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Estimated Cost Per Person</span>
                    <span className="font-mono text-slate-700 tabular-nums">
                      {formatBDT(booking.costPerPerson)}
                    </span>
                  </div>
                  <div className="pt-3 border-t border-slate-200 flex items-baseline justify-between">
                    <span className="text-base font-bold text-slate-900">Total Payable Amount</span>
                    <span className="font-mono text-2xl font-extrabold text-[#064E3B] tabular-nums">
                      {formatBDT(booking.totalCost)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Payment Attempt History */}
              {booking.transactions && booking.transactions.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-3">
                  <h2 className="text-sm font-bold text-slate-900">Transaction History</h2>
                  <div className="divide-y divide-slate-100 text-xs">
                    {booking.transactions.map((tx) => (
                      <div key={tx.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-mono font-semibold text-slate-900 break-all">
                            {tx.tranId}
                          </div>
                          <div className="text-slate-500 mt-0.5">
                            {tx.paymentMethod} via {tx.gatewayProvider} ·{' '}
                            {new Date(tx.createdAt).toLocaleString()}
                          </div>
                          {tx.failureReason && (
                            <div className="text-red-700 mt-0.5">{tx.failureReason}</div>
                          )}
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="font-mono font-bold text-slate-900 tabular-nums">
                            {formatBDT(tx.amount)}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded font-semibold ${
                              tx.status === 'PAID'
                                ? 'bg-emerald-100 text-emerald-800'
                                : tx.status === 'FAILED'
                                ? 'bg-red-100 text-red-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {tx.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Right: Payment Method Selection & Pay Now */}
            <div className="lg:col-span-5">
              <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5 lg:sticky lg:top-24">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <h2 className="text-base font-bold text-slate-900">Select Payment Method</h2>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#064E3B]">
                    <Lock className="w-3.5 h-3.5" />
                    <span>Server Verified</span>
                  </span>
                </div>

                {isPaid ? (
                  <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2 text-sm text-emerald-900">
                    <div className="font-bold flex items-center gap-2">
                      <ShieldCheck className="w-5 h-5 text-emerald-700" />
                      <span>Paid &amp; Confirmed</span>
                    </div>
                    <p className="text-xs">
                      Paid {formatBDT(booking.paidAmount || booking.totalCost)} via{' '}
                      <strong>{booking.paymentMethod || 'Gateway'}</strong>.
                    </p>
                    <Link
                      to={`/dashboard/my-bookings/${booking.id}`}
                      className="inline-block mt-2 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#064E3B]"
                    >
                      View Confirmed Booking
                    </Link>
                  </div>
                ) : isCancelled ? (
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-2">
                    <div className="font-bold text-slate-900">Booking Cancelled</div>
                    <p>This booking has been cancelled and cannot accept payment.</p>
                    <Link
                      to="/dashboard/plan-trip"
                      className="inline-block px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#064E3B]"
                    >
                      Plan a New Trip
                    </Link>
                  </div>
                ) : (
                  <>
                    <div className="space-y-3">
                      {methods.map((m) => {
                        const selected = selectedMethod === m.method;
                        return (
                          <button
                            key={m.method}
                            type="button"
                            onClick={() => setSelectedMethod(m.method)}
                            className={`w-full text-left p-4 rounded-xl border transition-colors flex items-start gap-3 min-h-[68px] ${
                              selected
                                ? 'border-[#064E3B] bg-emerald-50/50 ring-1 ring-[#064E3B]'
                                : 'border-slate-200 hover:border-slate-300 bg-white'
                            }`}
                          >
                            <div className="w-10 h-10 rounded-lg bg-[#064E3B]/10 text-[#064E3B] flex items-center justify-center shrink-0">
                              {m.method === 'BKASH' && <Smartphone className="w-5 h-5" />}
                              {m.method === 'NAGAD' && <Wallet className="w-5 h-5" />}
                              {m.method === 'CARD' && <CreditCard className="w-5 h-5" />}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-sm font-bold text-slate-900">{m.label}</span>
                                <span
                                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                                    m.configured
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {m.configured ? `${m.environment.toUpperCase()} READY` : 'CREDENTIALS NEEDED'}
                                </span>
                              </div>
                              <p className="text-xs text-slate-500 mt-0.5">{m.subtitle}</p>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {activeMethodObj && !activeMethodObj.configured && (
                      <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
                        <div className="font-semibold">Gateway Merchant Credentials Not Configured</div>
                        <p>
                          Configure <span className="font-mono">{activeMethodObj.missingEnvVars.join(', ')}</span> in your server environment to enable live/sandbox {activeMethodObj.label} checkout.
                        </p>
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={submitting || !activeMethodObj?.configured}
                      onClick={handlePayNow}
                      className="w-full py-3.5 px-5 rounded-xl text-sm font-bold text-white bg-[#064E3B] hover:bg-[#065F46] disabled:opacity-50 transition-colors min-h-[48px]"
                    >
                      {submitting
                        ? 'Redirecting to Secure Gateway...'
                        : `Pay Now · ${formatBDT(booking.totalCost)}`}
                    </button>

                    <p className="text-[11px] text-slate-500 leading-relaxed text-center">
                      Card numbers and mobile wallet PINs are entered strictly on the authorized payment gateway checkout — GhuriGo never collects or stores card numbers or CVV codes.
                    </p>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
