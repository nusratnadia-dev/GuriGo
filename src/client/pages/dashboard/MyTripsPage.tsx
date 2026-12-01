import { AlertTriangle, ArrowLeft, CalendarCheck, Edit3, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { TripRecord } from '../../../shared/types.ts';
import { DashboardLayout } from '../../components/DashboardLayout.tsx';
import { apiRequest, formatBDT } from '../../lib/api.ts';

export function MyTripsPage() {
  const navigate = useNavigate();
  const [trips, setTrips] = useState<TripRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadTrips = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ items: TripRecord[] }>('/api/user/trips');
      setTrips(res.items || []);
    } catch (err: any) {
      setError(err?.message || 'Unable to load trips.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTrips();
  }, []);

  const handleDelete = async (id: number) => {
    setBusyId(id);
    setError(null);
    try {
      await apiRequest(`/api/user/trips/${id}`, { method: 'DELETE' });
      setTrips((prev) => prev.filter((t) => t.id !== id));
      setConfirmDeleteId(null);
    } catch (err: any) {
      setError(err?.message || 'Unable to delete trip.');
    } finally {
      setBusyId(null);
    }
  };

  const handleBookNow = async (tripId: number) => {
    setBusyId(tripId);
    setError(null);
    try {
      const res = await apiRequest<{ booking: { id: number } }>('/api/payments/bookings', {
        method: 'POST',
        body: { tripId },
      });
      navigate(`/dashboard/checkout/${res.booking.id}`);
    } catch (err: any) {
      setError(err?.message || 'Unable to prepare booking.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <DashboardLayout title="My Trips">
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">My Saved Trips</h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Reopen saved Bangladesh itineraries, adjust transport or rooms, or continue to booking &amp; payment.
            </p>
          </div>
          <Link
            to="/dashboard/plan-trip"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#064E3B] hover:bg-[#065F46] whitespace-nowrap"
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
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-32 rounded-xl bg-white border border-slate-200 animate-pulse" />
            ))}
          </div>
        ) : trips.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
            <h2 className="text-lg font-bold text-slate-900">No Saved Travel Plans Yet</h2>
            <p className="text-sm text-slate-600">
              Start planning a domestic trip to compare sample bus, train, air, and hotel costs in BDT.
            </p>
            <Link
              to="/dashboard/plan-trip"
              className="inline-block px-5 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#064E3B]"
            >
              Plan Your First Trip
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {trips.map((trip) => (
              <div
                key={trip.id}
                className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="text-xs text-slate-500 tabular-nums">
                      {trip.departureDate}
                      {trip.returnDate ? ` → ${trip.returnDate}` : ' (One-Way)'} · {trip.travelers}{' '}
                      traveler{trip.travelers > 1 ? 's' : ''} · {trip.nights} night
                      {trip.nights === 1 ? '' : 's'} · Status:{' '}
                      <span className="font-semibold text-[#064E3B]">{trip.status}</span>
                    </div>
                    <h2 className="text-lg font-bold text-slate-900">
                      <Link to={`/dashboard/my-trips/${trip.id}`} className="hover:text-[#064E3B]">
                        {trip.sourceLocation} → {trip.destinationName}
                      </Link>
                    </h2>
                    <div className="text-xs text-slate-600 space-y-0.5">
                      <div>Transport: {trip.transportSummary || 'Not selected yet'}</div>
                      <div>
                        Hotel: {trip.hotelName ? `${trip.hotelName} (${trip.numRooms} × ${trip.roomTypeName})` : 'Not selected yet'}
                      </div>
                    </div>
                    {trip.priceChanged && (
                      <div className="inline-flex items-center gap-1.5 text-xs text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded mt-2">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>
                          Catalog prices updated since saving — current estimate is{' '}
                          <strong className="font-mono">{formatBDT(trip.recalculatedTotal || trip.totalBudget)}</strong>
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="md:text-right shrink-0 space-y-1">
                    <div className="font-mono text-2xl font-extrabold text-[#064E3B] tabular-nums">
                      {formatBDT(trip.totalBudget)}
                    </div>
                    <div className="text-xs text-slate-500 tabular-nums">
                      {formatBDT(trip.costPerPerson)} per person
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/dashboard/my-trips/${trip.id}`}
                      className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 border border-slate-200 hover:bg-slate-50"
                    >
                      View Details
                    </Link>
                    <Link
                      to={`/dashboard/plan-trip?editId=${trip.id}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 border border-slate-200 hover:bg-slate-50"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit / Continue Planning</span>
                    </Link>
                    {trip.transportOptionId && trip.roomTypeId && (
                      <button
                        type="button"
                        disabled={busyId === trip.id}
                        onClick={() => handleBookNow(trip.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#064E3B] hover:bg-[#065F46] disabled:opacity-50"
                      >
                        <CalendarCheck className="w-3.5 h-3.5" />
                        <span>{busyId === trip.id ? 'Preparing...' : 'Continue to Booking'}</span>
                      </button>
                    )}
                  </div>

                  {confirmDeleteId === trip.id ? (
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-red-700 font-medium">Confirm delete?</span>
                      <button
                        type="button"
                        disabled={busyId === trip.id}
                        onClick={() => handleDelete(trip.id)}
                        className="px-2.5 py-1 rounded bg-red-600 text-white font-semibold"
                      >
                        Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2.5 py-1 rounded border border-slate-200 text-slate-600"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(trip.id)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-red-700"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}

export function TripDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [trip, setTrip] = useState<TripRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [booking, setBooking] = useState(false);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const res = await apiRequest<{ trip: TripRecord }>(`/api/user/trips/${id}`);
        setTrip(res.trip);
      } catch (err: any) {
        setError(err?.message || 'Unable to load trip.');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [id]);

  const handleBook = async () => {
    if (!trip) return;
    setBooking(true);
    setError(null);
    try {
      const res = await apiRequest<{ booking: { id: number } }>('/api/payments/bookings', {
        method: 'POST',
        body: { tripId: trip.id },
      });
      navigate(`/dashboard/checkout/${res.booking.id}`);
    } catch (err: any) {
      setError(err?.message || 'Unable to prepare booking.');
    } finally {
      setBooking(false);
    }
  };

  return (
    <DashboardLayout title="Trip Details">
      <div className="space-y-6">
        <Link
          to="/dashboard/my-trips"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#064E3B]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to My Trips</span>
        </Link>

        {loading ? (
          <div className="h-64 rounded-xl bg-white border border-slate-200 animate-pulse" />
        ) : error || !trip ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-sm text-red-700">
            {error || 'Trip not found.'}
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-100">
              <div>
                <div className="text-xs text-slate-500">
                  Trip #{trip.id} · Status: {trip.status}
                </div>
                <h1 className="text-2xl font-extrabold text-slate-900 mt-1">
                  {trip.sourceLocation} → {trip.destinationName}
                </h1>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  to={`/dashboard/plan-trip?editId=${trip.id}`}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-700 border border-slate-200 hover:bg-slate-50"
                >
                  Edit Plan
                </Link>
                {trip.transportOptionId && trip.roomTypeId && (
                  <button
                    type="button"
                    disabled={booking}
                    onClick={handleBook}
                    className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#064E3B] hover:bg-[#065F46] disabled:opacity-50"
                  >
                    {booking ? 'Preparing...' : 'Continue to Booking'}
                  </button>
                )}
              </div>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-10 gap-y-4 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Dates</dt>
                <dd className="font-mono font-medium text-slate-900 mt-0.5 tabular-nums">
                  {trip.departureDate}
                  {trip.returnDate ? ` to ${trip.returnDate}` : ' (One-Way)'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Travelers & Nights</dt>
                <dd className="font-medium text-slate-900 mt-0.5 tabular-nums">
                  {trip.travelers} travelers · {trip.nights} nights ({trip.tripType.replace('_', ' ')})
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Sample Transport</dt>
                <dd className="font-medium text-slate-900 mt-0.5">
                  {trip.transportSummary || 'Not selected'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Sample Hotel & Rooms</dt>
                <dd className="font-medium text-slate-900 mt-0.5">
                  {trip.hotelName
                    ? `${trip.hotelName} · ${trip.numRooms} × ${trip.roomTypeName}`
                    : 'Not selected'}
                </dd>
              </div>
            </dl>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 pt-5 border-t border-slate-100">
              <div className="p-4 rounded-lg bg-[#F8FAF9] border border-slate-200">
                <div className="text-xs text-slate-500">Transportation</div>
                <div className="font-mono text-lg font-bold text-slate-900 tabular-nums mt-1">
                  {formatBDT(trip.transportCost)}
                </div>
              </div>
              <div className="p-4 rounded-lg bg-[#F8FAF9] border border-slate-200">
                <div className="text-xs text-slate-500">Hotel Accommodation</div>
                <div className="font-mono text-lg font-bold text-slate-900 tabular-nums mt-1">
                  {formatBDT(trip.hotelCost)}
                </div>
              </div>
              <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200">
                <div className="text-xs text-emerald-800 font-medium">Total Estimate</div>
                <div className="font-mono text-lg font-extrabold text-[#064E3B] tabular-nums mt-1">
                  {formatBDT(trip.totalBudget)}
                </div>
              </div>
              <div className="p-4 rounded-lg bg-[#F8FAF9] border border-slate-200">
                <div className="text-xs text-slate-500">Cost Per Person</div>
                <div className="font-mono text-lg font-bold text-slate-900 tabular-nums mt-1">
                  {formatBDT(trip.costPerPerson)}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
