import {
  ArrowLeft,
  ArrowRight,
  BedDouble,
  Bus,
  Check,
  CheckCircle2,
  LocateFixed,
  Plane,
  Save,
  Train,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type {
  BudgetBreakdown,
  Hotel,
  TransportCategory,
  TransportOption,
  TripRecord,
  TripType,
} from '../../../shared/types.ts';
import type { PublicDestinationCard } from '../../components/CmsSectionRenderer.tsx';
import { DashboardLayout } from '../../components/DashboardLayout.tsx';
import { SafeImage } from '../../components/SafeImage.tsx';
import { apiRequest, formatBDT } from '../../lib/api.ts';

function getTodayIso(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const BD_HUBS = [
  { name: 'Dhaka', lat: 23.8103, lng: 90.4125 },
  { name: 'Chattogram', lat: 22.3569, lng: 91.7832 },
  { name: 'Sylhet', lat: 24.8949, lng: 91.8687 },
  { name: 'Khulna', lat: 22.8456, lng: 89.5403 },
  { name: 'Rajshahi', lat: 24.3745, lng: 88.6042 },
  { name: 'Barishal', lat: 22.701, lng: 90.3535 },
];

function nearestBangladeshCity(lat: number, lng: number): string {
  let best = BD_HUBS[0];
  let bestDist = Infinity;
  for (const hub of BD_HUBS) {
    const d = Math.hypot(hub.lat - lat, hub.lng - lng);
    if (d < bestDist) {
      bestDist = d;
      best = hub;
    }
  }
  return best.name;
}

export function PlanTripPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const editIdParam = searchParams.get('editId');
  const destIdParam = searchParams.get('destinationId');

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [destinations, setDestinations] = useState<PublicDestinationCard[]>([]);
  const [availableSources, setAvailableSources] = useState<string[]>(['Dhaka', 'Chattogram']);

  // Form state
  const [editId, setEditId] = useState<number | null>(editIdParam ? Number(editIdParam) : null);
  const [sourceLocation, setSourceLocation] = useState('Dhaka');
  const [destinationId, setDestinationId] = useState<number>(destIdParam ? Number(destIdParam) : 0);
  const [tripType, setTripType] = useState<TripType>('ROUND_TRIP');
  const [departureDate, setDepartureDate] = useState(getTodayIso(7));
  const [returnDate, setReturnDate] = useState(getTodayIso(10));
  const [oneWayNights, setOneWayNights] = useState(2);
  const [travelers, setTravelers] = useState(2);
  const [notes, setNotes] = useState('');

  // Step 2: Transport
  const [transports, setTransports] = useState<TransportOption[]>([]);
  const [transportCategory, setTransportCategory] = useState<'ALL' | TransportCategory>('ALL');
  const [transportSort, setTransportSort] = useState<'price_asc' | 'price_desc'>('price_asc');
  const [selectedTransportId, setSelectedTransportId] = useState<number | null>(null);
  const [loadingTransports, setLoadingTransports] = useState(false);

  // Step 3: Hotels & Rooms
  const [hotels, setHotels] = useState<Hotel[]>([]);
  const [selectedHotelId, setSelectedHotelId] = useState<number | null>(null);
  const [selectedRoomTypeId, setSelectedRoomTypeId] = useState<number | null>(null);
  const [numRooms, setNumRooms] = useState(1);
  const [loadingHotels, setLoadingHotels] = useState(false);

  // Step 4: Server-Authoritative Budget
  const [serverCalc, setServerCalc] = useState<{
    destinationName: string;
    nights: number;
    transportSummary: string | null;
    hotelName: string | null;
    roomSummary: string | null;
    budget: BudgetBreakdown;
  } | null>(null);
  const [calculating, setCalculating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [bookingNow, setBookingNow] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Load published destinations & edit trip if present
  useEffect(() => {
    async function init() {
      try {
        const [destRes, trRes] = await Promise.all([
          apiRequest<{ items: PublicDestinationCard[] }>('/api/public/destinations?limit=50'),
          apiRequest<{ availableSources: string[] }>('/api/public/transport'),
        ]);
        const list = destRes.items || [];
        setDestinations(list);
        if (trRes.availableSources?.length) setAvailableSources(trRes.availableSources);

        if (editIdParam) {
          const tripRes = await apiRequest<{ trip: TripRecord }>(`/api/user/trips/${editIdParam}`);
          const t = tripRes.trip;
          setEditId(t.id);
          setSourceLocation(t.sourceLocation);
          setDestinationId(t.destinationId);
          setTripType(t.tripType);
          setDepartureDate(t.departureDate);
          if (t.returnDate) setReturnDate(t.returnDate);
          setOneWayNights(t.nights);
          setTravelers(t.travelers);
          setSelectedTransportId(t.transportOptionId);
          setSelectedHotelId(t.hotelId);
          setSelectedRoomTypeId(t.roomTypeId);
          setNumRooms(t.numRooms || 1);
          setNotes(t.notes || '');
        } else if (destIdParam) {
          setDestinationId(Number(destIdParam));
        } else if (list.length > 0) {
          setDestinationId(list[0].id);
        }
      } catch (err: any) {
        setError(err?.message || 'Unable to load destinations.');
      }
    }
    init();
  }, [editIdParam, destIdParam]);

  // Fetch sample transports whenever step 2 is active or filter changes
  useEffect(() => {
    if (!destinationId) return;
    let active = true;
    async function loadTransports() {
      setLoadingTransports(true);
      try {
        const params = new URLSearchParams({
          sourceCity: sourceLocation.trim(),
          destinationId: String(destinationId),
          sort: transportSort,
        });
        if (transportCategory !== 'ALL') params.set('category', transportCategory);
        const res = await apiRequest<{ items: TransportOption[] }>(
          `/api/public/transport?${params.toString()}`
        );
        if (active) setTransports(res.items || []);
      } finally {
        if (active) setLoadingTransports(false);
      }
    }
    loadTransports();
    return () => {
      active = false;
    };
  }, [sourceLocation, destinationId, transportCategory, transportSort]);

  // Fetch sample hotels for selected destination
  useEffect(() => {
    if (!destinationId) return;
    let active = true;
    async function loadHotels() {
      setLoadingHotels(true);
      try {
        const res = await apiRequest<{ items: Hotel[] }>(
          `/api/public/hotels?destinationId=${destinationId}`
        );
        if (active) setHotels(res.items || []);
      } finally {
        if (active) setLoadingHotels(false);
      }
    }
    loadHotels();
    return () => {
      active = false;
    };
  }, [destinationId]);

  // Compute server-verified budget whenever reaching Step 4
  useEffect(() => {
    if (step !== 4 || !destinationId) return;
    let active = true;
    async function calc() {
      setCalculating(true);
      setError(null);
      try {
        const res = await apiRequest<any>('/api/user/trips/calculate', {
          method: 'POST',
          body: buildPayload('SAVED'),
        });
        if (active) setServerCalc(res);
      } catch (err: any) {
        if (active) setError(err?.message || 'Budget calculation failed.');
      } finally {
        if (active) setCalculating(false);
      }
    }
    calc();
    return () => {
      active = false;
    };
  }, [
    step,
    sourceLocation,
    destinationId,
    departureDate,
    returnDate,
    tripType,
    travelers,
    oneWayNights,
    selectedTransportId,
    selectedHotelId,
    selectedRoomTypeId,
    numRooms,
  ]);

  const selectedDestination = destinations.find((d) => d.id === destinationId);

  const computedNightsPreview = (() => {
    if (tripType === 'ROUND_TRIP' && departureDate && returnDate) {
      const diff = Math.round(
        (new Date(`${returnDate}T00:00:00Z`).getTime() -
          new Date(`${departureDate}T00:00:00Z`).getTime()) /
          86400000
      );
      return diff > 0 ? diff : 0;
    }
    return oneWayNights;
  })();

  const buildPayload = (status: 'DRAFT' | 'SAVED') => ({
    sourceLocation: sourceLocation.trim(),
    destinationId,
    departureDate,
    returnDate: tripType === 'ROUND_TRIP' ? returnDate : null,
    tripType,
    travelers,
    nights: computedNightsPreview,
    transportOptionId: selectedTransportId,
    hotelId: selectedHotelId,
    roomTypeId: selectedRoomTypeId,
    numRooms: selectedRoomTypeId ? numRooms : 0,
    status,
    notes: notes.trim() || null,
  });

  const validateStep1 = (): boolean => {
    setError(null);
    if (!sourceLocation.trim() || sourceLocation.trim().length < 2) {
      setError('Please enter your starting location in Bangladesh.');
      return false;
    }
    if (!destinationId) {
      setError('Please select a destination.');
      return false;
    }
    if (
      selectedDestination &&
      sourceLocation.trim().toLowerCase() === selectedDestination.name.toLowerCase()
    ) {
      setError('Starting location and destination cannot be identical.');
      return false;
    }
    if (departureDate < getTodayIso(0)) {
      setError('Departure date cannot be in the past.');
      return false;
    }
    if (tripType === 'ROUND_TRIP') {
      if (!returnDate || returnDate <= departureDate) {
        setError('Return date must be after departure date for round trips.');
        return false;
      }
    }
    if (travelers < 1) {
      setError('At least 1 traveler is required.');
      return false;
    }
    return true;
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by your browser. Please type your city manually.');
      return;
    }
    setLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nearest = nearestBangladeshCity(pos.coords.latitude, pos.coords.longitude);
        setSourceLocation(nearest);
        setLocating(false);
      },
      () => {
        setError('Location permission denied. You can type or choose your departure city manually.');
        setLocating(false);
      },
      { timeout: 8000 }
    );
  };

  const handleSaveTrip = async (thenBook = false) => {
    if (!validateStep1()) return;
    setError(null);
    setSuccessMsg(null);
    if (thenBook) setBookingNow(true);
    else setSaving(true);

    try {
      let savedTrip: TripRecord;
      if (editId) {
        const res = await apiRequest<{ trip: TripRecord; message: string }>(
          `/api/user/trips/${editId}`,
          { method: 'PUT', body: buildPayload('SAVED') }
        );
        savedTrip = res.trip;
      } else {
        const res = await apiRequest<{ trip: TripRecord; message: string }>('/api/user/trips', {
          method: 'POST',
          body: buildPayload('SAVED'),
        });
        savedTrip = res.trip;
        setEditId(savedTrip.id);
      }

      if (thenBook) {
        const bookingRes = await apiRequest<{ booking: { id: number } }>('/api/payments/bookings', {
          method: 'POST',
          body: { tripId: savedTrip.id },
        });
        navigate(`/dashboard/checkout/${bookingRes.booking.id}`);
      } else {
        setSuccessMsg('Travel plan saved to your My Trips list.');
        navigate(`/dashboard/my-trips/${savedTrip.id}`);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to save travel plan.');
    } finally {
      setSaving(false);
      setBookingNow(false);
    }
  };

  const steps = [
    { num: 1 as const, label: '01. Trip Details' },
    { num: 2 as const, label: '02. Sample Transport' },
    { num: 3 as const, label: '03. Hotel & Rooms' },
    { num: 4 as const, label: '04. Budget Summary' },
  ];

  return (
    <DashboardLayout title={editId ? 'Edit Travel Plan' : 'Plan a Trip'}>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
              {editId ? 'Update Saved Travel Plan' : 'Plan Your Bangladesh Domestic Trip'}
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Compare sample transport fares and per-room hotel rates with server-validated BDT totals.
            </p>
          </div>
        </div>

        {/* Step Indicator */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-1.5 bg-white border border-slate-200 rounded-xl">
          {steps.map((s) => (
            <button
              key={s.num}
              type="button"
              onClick={() => {
                if (s.num > 1 && !validateStep1()) return;
                setStep(s.num);
              }}
              className={`py-2.5 px-2.5 sm:px-3 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors text-center leading-tight ${
                step === s.num
                  ? 'bg-[#064E3B] text-white'
                  : step > s.num
                  ? 'bg-emerald-50 text-[#064E3B]'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
            {error}
          </div>
        )}
        {successMsg && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* STEP 1: BASIC TRIP INFORMATION */}
        {step === 1 && (
          <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">
                    Starting Location (Bangladesh)
                  </label>
                  <button
                    type="button"
                    onClick={handleUseMyLocation}
                    disabled={locating}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#064E3B] hover:underline disabled:opacity-50"
                  >
                    <LocateFixed className="w-3.5 h-3.5" />
                    <span>{locating ? 'Locating...' : 'Use My Location'}</span>
                  </button>
                </div>
                <input
                  type="text"
                  value={sourceLocation}
                  onChange={(e) => setSourceLocation(e.target.value)}
                  placeholder="e.g. Dhaka, Chattogram"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
                />
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {availableSources.map((city) => (
                    <button
                      key={city}
                      type="button"
                      onClick={() => setSourceLocation(city)}
                      className={`px-2.5 py-1 rounded text-xs font-medium border transition-colors ${
                        sourceLocation.toLowerCase() === city.toLowerCase()
                          ? 'bg-[#064E3B] text-white border-[#064E3B]'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {city}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Destination in Bangladesh
                </label>
                <select
                  value={destinationId}
                  onChange={(e) => {
                    const nextId = Number(e.target.value);
                    setDestinationId(nextId);
                    setSelectedTransportId(null);
                    setSelectedHotelId(null);
                    setSelectedRoomTypeId(null);
                  }}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
                >
                  <option value={0}>Select a destination...</option>
                  {destinations.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.division})
                    </option>
                  ))}
                </select>
                <p className="text-xs text-slate-500">
                  GhuriGo supports Bangladesh domestic destinations only.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-5 pt-2">
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">Trip Type</label>
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                  {(['ROUND_TRIP', 'ONE_WAY'] as TripType[]).map((tt) => (
                    <button
                      key={tt}
                      type="button"
                      onClick={() => setTripType(tt)}
                      className={`py-1.5 text-xs font-semibold rounded-md transition-colors ${
                        tripType === tt ? 'bg-white text-[#064E3B] shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      {tt === 'ROUND_TRIP' ? 'Round Trip' : 'One-Way'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">Departure Date</label>
                <input
                  type="date"
                  min={getTodayIso(0)}
                  value={departureDate}
                  onChange={(e) => {
                    setDepartureDate(e.target.value);
                    if (returnDate <= e.target.value) {
                      const next = new Date(`${e.target.value}T00:00:00Z`);
                      next.setDate(next.getDate() + 2);
                      setReturnDate(next.toISOString().slice(0, 10));
                    }
                  }}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
                />
              </div>

              {tripType === 'ROUND_TRIP' ? (
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Return Date ({computedNightsPreview} night{computedNightsPreview === 1 ? '' : 's'})
                  </label>
                  <input
                    type="date"
                    min={departureDate}
                    value={returnDate}
                    onChange={(e) => setReturnDate(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
                  />
                </div>
              ) : (
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-700">Hotel Nights</label>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={oneWayNights}
                    onChange={(e) => setOneWayNights(Math.max(0, Number(e.target.value)))}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
                  />
                </div>
              )}

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">Travelers</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={travelers}
                  onChange={(e) => setTravelers(Math.max(1, Number(e.target.value)))}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
                />
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  if (validateStep1()) setStep(2);
                }}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#064E3B] hover:bg-[#065F46]"
              >
                <span>Continue to Transport</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: SAMPLE TRANSPORT SELECTION */}
        {step === 2 && (
          <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Sample Transport: {sourceLocation} → {selectedDestination?.name}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Sample estimated fares from our database (not live ticket prices or seat availability).
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  {(['ALL', 'BUS', 'TRAIN', 'AIRPLANE'] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setTransportCategory(cat)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                        transportCategory === cat
                          ? 'bg-white text-[#064E3B] shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      {cat === 'ALL' ? 'All' : cat === 'AIRPLANE' ? 'Air' : cat.charAt(0) + cat.slice(1).toLowerCase()}
                    </button>
                  ))}
                </div>
                <select
                  value={transportSort}
                  onChange={(e) => setTransportSort(e.target.value as any)}
                  className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white"
                >
                  <option value="price_asc">Lowest Estimated Fare</option>
                  <option value="price_desc">Highest Estimated Fare</option>
                </select>
              </div>
            </div>

            {loadingTransports ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-32 rounded-xl bg-slate-100 animate-pulse" />
                ))}
              </div>
            ) : transports.length === 0 ? (
              <div className="p-10 rounded-xl border border-dashed border-slate-300 text-center space-y-3">
                <div className="text-sm font-semibold text-slate-800">
                  No sample transport route matched {sourceLocation} → {selectedDestination?.name}
                </div>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Try switching your starting city (for example: {availableSources.join(', ')}) or clear the category filter.
                </p>
                <div className="flex flex-wrap justify-center gap-2 pt-1">
                  {availableSources.map((src) => (
                    <button
                      key={src}
                      type="button"
                      onClick={() => setSourceLocation(src)}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 hover:bg-slate-50"
                    >
                      Switch origin to {src}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {transports.map((t) => {
                  const selected = selectedTransportId === t.id;
                  const estTotal = t.estimatedPrice * travelers * (tripType === 'ROUND_TRIP' ? 2 : 1);
                  return (
                    <div
                      key={t.id}
                      onClick={() => setSelectedTransportId(t.id)}
                      className={`cursor-pointer rounded-xl p-5 border transition-colors flex flex-col justify-between gap-4 ${
                        selected
                          ? 'border-[#064E3B] bg-emerald-50/40 ring-1 ring-[#064E3B]'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4">
                        <div className="space-y-1 min-w-0">
                          <div className="text-xs font-semibold text-[#064E3B] flex flex-wrap items-center gap-1.5">
                            {t.category === 'BUS' && <Bus className="w-3.5 h-3.5" />}
                            {t.category === 'TRAIN' && <Train className="w-3.5 h-3.5" />}
                            {t.category === 'AIRPLANE' && <Plane className="w-3.5 h-3.5" />}
                            <span>{t.category}</span>
                            <span className="text-slate-400">·</span>
                            <span className="text-slate-500 font-normal">{t.durationText}</span>
                          </div>
                          <h3 className="text-base font-bold text-slate-900">{t.companyName}</h3>
                          <div className="text-xs text-slate-600">{t.routeName}</div>
                          {t.description && (
                            <p className="text-xs text-slate-500 pt-1">{t.description}</p>
                          )}
                        </div>
                        <div className="text-left sm:text-right shrink-0">
                          <div className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                            {formatBDT(t.estimatedPrice)}
                          </div>
                          <div className="text-[11px] text-slate-500">per person (1-way)</div>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                        <span className="text-slate-600 tabular-nums">
                          {travelers} traveler{travelers > 1 ? 's' : ''} ({tripType === 'ROUND_TRIP' ? 'round-trip ×2' : 'one-way'}):{' '}
                          <strong className="font-mono text-slate-900">{formatBDT(estTotal)}</strong>
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            selected ? 'text-[#064E3B]' : 'text-slate-600'
                          }`}
                        >
                          {selected ? (
                            <>
                              <Check className="w-3.5 h-3.5" /> Selected
                            </>
                          ) : (
                            'Select'
                          )}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium text-slate-700 border border-slate-200 hover:bg-slate-50"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={() => setStep(3)}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#064E3B] hover:bg-[#065F46]"
              >
                <span>Continue to Hotels</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: SAMPLE HOTEL & ROOM CONFIGURATION */}
        {step === 3 && (
          <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Sample Hotels in {selectedDestination?.name}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Accommodation is calculated per room per night ({computedNightsPreview} night
                  {computedNightsPreview === 1 ? '' : 's'}) — never per bed. Sample estimates only.
                </p>
              </div>
              <div className="flex items-center gap-3">
                <label className="text-xs font-semibold text-slate-700 whitespace-nowrap">
                  Number of Rooms
                </label>
                <div className="flex items-center border border-slate-200 rounded-lg overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setNumRooms((r) => Math.max(1, r - 1))}
                    className="px-3 py-1.5 text-sm font-bold hover:bg-slate-100"
                  >
                    −
                  </button>
                  <span className="px-4 py-1.5 font-mono text-sm font-semibold tabular-nums">
                    {numRooms}
                  </span>
                  <button
                    type="button"
                    onClick={() => setNumRooms((r) => Math.min(20, r + 1))}
                    className="px-3 py-1.5 text-sm font-bold hover:bg-slate-100"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            {loadingHotels ? (
              <div className="space-y-4">
                {[1, 2].map((i) => (
                  <div key={i} className="h-44 rounded-xl bg-slate-100 animate-pulse" />
                ))}
              </div>
            ) : hotels.length === 0 ? (
              <div className="p-10 rounded-xl border border-dashed border-slate-300 text-center text-sm text-slate-500">
                No sample hotels are currently listed for {selectedDestination?.name}. You can still proceed to calculate transport costs.
              </div>
            ) : (
              <div className="space-y-5">
                {hotels.map((hotel) => (
                  <div
                    key={hotel.id}
                    className="border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 md:grid-cols-12"
                  >
                    <div className="md:col-span-4 bg-slate-100 min-h-[180px]">
                      <SafeImage
                        src={hotel.imageUrl}
                        alt={hotel.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="md:col-span-8 p-5 space-y-4">
                      <div>
                        <div className="text-xs text-slate-500">
                          {hotel.locationInfo} · {hotel.ratingLabel}
                        </div>
                        <h3 className="text-base font-bold text-slate-900 mt-0.5">{hotel.name}</h3>
                        <p className="text-xs text-slate-600 mt-1">{hotel.description}</p>
                      </div>

                      <div className="space-y-2">
                        {(hotel.roomTypes || []).map((room) => {
                          const isSelected = selectedRoomTypeId === room.id;
                          const roomTotal = room.pricePerNight * numRooms * computedNightsPreview;
                          return (
                            <div
                              key={room.id}
                              onClick={() => {
                                setSelectedHotelId(hotel.id);
                                setSelectedRoomTypeId(room.id);
                              }}
                              className={`cursor-pointer p-3.5 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                                isSelected
                                  ? 'border-[#064E3B] bg-emerald-50/50 ring-1 ring-[#064E3B]'
                                  : 'border-slate-200 hover:border-slate-300'
                              }`}
                            >
                              <div>
                                <div className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                                  <BedDouble className="w-4 h-4 text-[#059669]" />
                                  <span>{room.name}</span>
                                </div>
                                <div className="text-xs text-slate-500 mt-0.5">
                                  {numRooms} room{numRooms > 1 ? 's' : ''} × {room.bedsPerRoom} bed
                                  {room.bedsPerRoom > 1 ? 's' : ''}/room · Up to {room.maxGuests * numRooms} guests
                                </div>
                              </div>
                              <div className="text-left sm:text-right shrink-0">
                                <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                                  {formatBDT(room.pricePerNight)} / room / night
                                </div>
                                <div className="text-xs text-[#064E3B] font-medium tabular-nums">
                                  {numRooms} room{numRooms > 1 ? 's' : ''} × {computedNightsPreview} night
                                  {computedNightsPreview === 1 ? '' : 's'} = {formatBDT(roomTotal)}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium text-slate-700 border border-slate-200 hover:bg-slate-50"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={() => setStep(4)}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#064E3B] hover:bg-[#065F46]"
              >
                <span>Review BDT Budget</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: SERVER-VALIDATED BUDGET SUMMARY */}
        {step === 4 && (
          <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-xl font-bold text-slate-900">Server-Verified BDT Budget Summary</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Calculated directly from database sample rates. Excludes food and restaurant expenses.
                </p>
              </div>
            </div>

            {calculating || !serverCalc ? (
              <div className="py-12 text-center text-sm text-slate-500">
                Calculating authoritative BDT estimate from database...
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                <div className="lg:col-span-7 space-y-4">
                  <dl className="divide-y divide-slate-100 text-sm">
                    <div className="py-2.5 flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-4">
                      <dt className="text-slate-500">Route</dt>
                      <dd className="font-semibold text-slate-900 sm:text-right break-words">
                        {sourceLocation} → {serverCalc.destinationName}
                      </dd>
                    </div>
                    <div className="py-2.5 flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-4">
                      <dt className="text-slate-500">Travel Dates</dt>
                      <dd className="font-mono text-slate-900 tabular-nums sm:text-right">
                        {departureDate}
                        {tripType === 'ROUND_TRIP' && returnDate ? ` to ${returnDate}` : ' (One-Way)'}
                      </dd>
                    </div>
                    <div className="py-2.5 flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-4">
                      <dt className="text-slate-500">Travelers & Stay</dt>
                      <dd className="font-medium text-slate-900 tabular-nums sm:text-right">
                        {serverCalc.budget.travelers} traveler{serverCalc.budget.travelers > 1 ? 's' : ''} ·{' '}
                        {serverCalc.budget.nights} night{serverCalc.budget.nights === 1 ? '' : 's'}
                      </dd>
                    </div>
                    <div className="py-2.5 flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-4">
                      <dt className="text-slate-500">Selected Sample Transport</dt>
                      <dd className="font-medium text-slate-900 sm:text-right break-words">
                        {serverCalc.transportSummary || 'None selected'}
                      </dd>
                    </div>
                    <div className="py-2.5 flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-4">
                      <dt className="text-slate-500">Sample Ticket Price</dt>
                      <dd className="font-mono text-slate-900 tabular-nums sm:text-right">
                        {formatBDT(serverCalc.budget.ticketPrice)} × {serverCalc.budget.travelers}
                        {serverCalc.budget.tripType === 'ROUND_TRIP' ? ' × 2 (round-trip)' : ' (one-way)'}
                      </dd>
                    </div>
                    <div className="py-2.5 flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-4">
                      <dt className="text-slate-500">Selected Sample Hotel</dt>
                      <dd className="font-medium text-slate-900 sm:text-right break-words">
                        {serverCalc.hotelName || 'None selected'}
                      </dd>
                    </div>
                    <div className="py-2.5 flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-4">
                      <dt className="text-slate-500">Room Configuration</dt>
                      <dd className="font-medium text-slate-900 sm:text-right break-words">
                        {serverCalc.roomSummary
                          ? `${serverCalc.budget.numRooms} × ${serverCalc.roomSummary}`
                          : 'No room selected'}
                      </dd>
                    </div>
                    <div className="py-2.5 flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-4">
                      <dt className="text-slate-500">Accommodation Formula</dt>
                      <dd className="font-mono text-slate-900 tabular-nums sm:text-right">
                        {formatBDT(serverCalc.budget.roomPricePerNight)} × {serverCalc.budget.numRooms} room
                        {serverCalc.budget.numRooms === 1 ? '' : 's'} × {serverCalc.budget.nights} night
                        {serverCalc.budget.nights === 1 ? '' : 's'}
                      </dd>
                    </div>
                  </dl>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Personal Trip Notes (Optional)
                    </label>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Packing reminders, preferred departure time..."
                      className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
                    />
                  </div>
                </div>

                {/* Totals Card */}
                <div className="lg:col-span-5 bg-[#F8FAF9] border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-6">
                  <div className="space-y-4">
                    <div className="text-xs font-semibold text-slate-500">Estimated Cost Breakdown (BDT)</div>
                    <div className="space-y-2.5 text-sm">
                      <div className="flex justify-between">
                        <span className="text-slate-600">Total Transportation</span>
                        <span className="font-mono font-semibold text-slate-900 tabular-nums">
                          {formatBDT(serverCalc.budget.transportCost)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">Total Hotel (Per Room)</span>
                        <span className="font-mono font-semibold text-slate-900 tabular-nums">
                          {formatBDT(serverCalc.budget.hotelCost)}
                        </span>
                      </div>
                    </div>

                    <div className="pt-4 border-t border-slate-200 space-y-2">
                      <div className="flex items-baseline justify-between">
                        <span className="text-sm font-bold text-slate-900">Overall Estimated Budget</span>
                        <span className="font-mono text-2xl font-extrabold text-[#064E3B] tabular-nums">
                          {formatBDT(serverCalc.budget.totalBudget)}
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between text-sm">
                        <span className="text-slate-600">Estimated Cost Per Person</span>
                        <span className="font-mono font-bold text-slate-900 tabular-nums">
                          {formatBDT(serverCalc.budget.costPerPerson)}
                        </span>
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Food &amp; restaurant expenses are excluded. Proceeding creates a booking summary where you can pay securely via bKash, Nagad, or Card.
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    <button
                      type="button"
                      disabled={saving || bookingNow}
                      onClick={() => handleSaveTrip(false)}
                      className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-semibold text-[#064E3B] bg-white border border-[#064E3B] hover:bg-emerald-50 disabled:opacity-50 min-h-[44px]"
                    >
                      <Save className="w-4 h-4" />
                      <span>{saving ? 'Saving...' : editId ? 'Update Saved Trip' : 'Save Trip for Later'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={saving || bookingNow || !selectedTransportId || !selectedRoomTypeId}
                      onClick={() => handleSaveTrip(true)}
                      className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#064E3B] hover:bg-[#065F46] disabled:opacity-50 min-h-[44px]"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{bookingNow ? 'Preparing Booking...' : 'Continue to Booking'}</span>
                    </button>
                    {(!selectedTransportId || !selectedRoomTypeId) && (
                      <p className="text-[11px] text-amber-700 text-center">
                        Select both a transport option and a hotel room to continue to booking.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            <div className="pt-4 border-t border-slate-100 flex justify-start">
              <button
                type="button"
                onClick={() => setStep(3)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium text-slate-700 border border-slate-200 hover:bg-slate-50"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Modify Hotel / Rooms</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
