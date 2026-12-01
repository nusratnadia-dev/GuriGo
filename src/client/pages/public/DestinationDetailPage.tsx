import { ArrowLeft, ArrowRight, BedDouble, Bus, MapPin, Plane, Train } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { Hotel, TransportOption } from '../../../shared/types.ts';
import { PublicLayout } from '../../components/PublicLayout.tsx';
import { SafeImage } from '../../components/SafeImage.tsx';
import { apiRequest, formatBDT } from '../../lib/api.ts';

interface DestinationDetail {
  id: number;
  name: string;
  slug: string;
  division: string;
  shortDescription: string;
  description: string;
  locationInfo: string;
  imageUrl: string;
  gallery: string[];
  hotels: Hotel[];
  transports: TransportOption[];
}

export function DestinationDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const [dest, setDest] = useState<DestinationDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const data = await apiRequest<DestinationDetail>(`/api/public/destinations/${slug}`);
        if (active) setDest(data);
      } catch (err: any) {
        if (active) setError(err?.message || 'Destination not found.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [slug]);

  return (
    <PublicLayout>
      {loading ? (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-6">
          <div className="h-80 rounded-2xl bg-slate-200/70 animate-pulse" />
          <div className="h-40 rounded-xl bg-slate-200/70 animate-pulse" />
        </div>
      ) : error || !dest ? (
        <div className="max-w-3xl mx-auto px-4 py-24 text-center space-y-4">
          <h1 className="text-2xl font-bold text-slate-900">Destination Not Found</h1>
          <p className="text-sm text-slate-600">{error || 'This destination may have been unpublished.'}</p>
          <Link
            to="/destinations"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#064E3B]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Destinations</span>
          </Link>
        </div>
      ) : (
        <>
          {/* Hero Header */}
          <div className="relative bg-[#032B21] text-white">
            <div className="absolute inset-0">
              <SafeImage src={dest.imageUrl} alt={dest.name} className="w-full h-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/25" />
            </div>
            <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-28">
              <Link
                to="/destinations"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-200 hover:text-white mb-6"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>All Bangladesh Destinations</span>
              </Link>
              <div className="max-w-3xl space-y-4">
                <div className="text-xs font-medium text-emerald-200 flex items-center gap-2">
                  <MapPin className="w-3.5 h-3.5" />
                  <span>{dest.locationInfo}</span>
                </div>
                <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white">
                  {dest.name}
                </h1>
                <p className="text-base sm:text-lg text-slate-100/90 leading-relaxed">
                  {dest.shortDescription}
                </p>
                <div className="pt-2">
                  <Link
                    to={`/dashboard/plan-trip?destinationId=${dest.id}`}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-lg text-sm font-semibold text-[#032B21] bg-white hover:bg-emerald-50 transition-colors"
                  >
                    <span>Plan a Trip to {dest.name}</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            </div>
          </div>

          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-16">
            {/* Overview & Quick Facts */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
              <div className="lg:col-span-8 space-y-4">
                <h2 className="text-2xl font-bold text-slate-900">About {dest.name}</h2>
                <p className="text-base text-slate-600 leading-relaxed whitespace-pre-line">
                  {dest.description}
                </p>
              </div>
              <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-4 h-fit">
                <h3 className="text-base font-bold text-slate-900">Planning Snapshot</h3>
                <dl className="space-y-3 text-sm divide-y divide-slate-100">
                  <div className="flex justify-between pt-1">
                    <dt className="text-slate-500">Division</dt>
                    <dd className="font-medium text-slate-900">{dest.division}</dd>
                  </div>
                  <div className="flex justify-between pt-3">
                    <dt className="text-slate-500">Sample Transport Routes</dt>
                    <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                      {dest.transports.length}
                    </dd>
                  </div>
                  <div className="flex justify-between pt-3">
                    <dt className="text-slate-500">Sample Hotels</dt>
                    <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                      {dest.hotels.length}
                    </dd>
                  </div>
                </dl>
                <p className="text-xs text-slate-500">
                  All transport tickets and hotel room rates shown below are sample estimates for domestic BDT budgeting.
                </p>
                <Link
                  to={`/dashboard/plan-trip?destinationId=${dest.id}`}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#064E3B] hover:bg-[#065F46]"
                >
                  <span>Estimate BDT Budget</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>

            {/* Sample Transport Options */}
            <section className="space-y-6">
              <div>
                <h2 className="text-2xl font-bold text-slate-900">Sample Transport Routes</h2>
                <p className="text-sm text-slate-600 mt-1">
                  Manually curated sample one-way fares per traveler (not live ticket availability).
                </p>
              </div>

              {dest.transports.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-8 text-sm text-slate-500">
                  No sample transport options are currently listed for {dest.name}.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {dest.transports.map((t) => (
                    <div
                      key={t.id}
                      className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1.5 font-medium text-[#064E3B]">
                            {t.category === 'BUS' && <Bus className="w-3.5 h-3.5" />}
                            {t.category === 'TRAIN' && <Train className="w-3.5 h-3.5" />}
                            {t.category === 'AIRPLANE' && <Plane className="w-3.5 h-3.5" />}
                            {t.category}
                          </span>
                          <span>From {t.sourceCity} · {t.durationText}</span>
                        </div>
                        <h3 className="text-base font-bold text-slate-900">{t.companyName}</h3>
                        <p className="text-xs text-slate-600">{t.routeName}</p>
                      </div>
                      <div className="pt-3 border-t border-slate-100 flex items-baseline justify-between">
                        <span className="text-xs text-slate-500">Estimated per person</span>
                        <span className="font-mono text-base font-bold text-slate-900 tabular-nums">
                          {formatBDT(t.estimatedPrice)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Sample Hotels & Room Types */}
            <section className="space-y-6">
              <div>
                <h2 className="text-2xl font-bold text-slate-900">Sample Hotels in {dest.name}</h2>
                <p className="text-sm text-slate-600 mt-1">
                  Sample accommodation rates priced strictly per room per night (not real-time availability).
                </p>
              </div>

              {dest.hotels.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-8 text-sm text-slate-500">
                  No sample hotels are currently listed for {dest.name}.
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {dest.hotels.map((hotel) => (
                    <div
                      key={hotel.id}
                      className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col"
                    >
                      <div className="aspect-[16/9] bg-slate-100 overflow-hidden">
                        <SafeImage
                          src={hotel.imageUrl}
                          alt={hotel.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="p-6 space-y-4 flex-1 flex flex-col">
                        <div>
                          <div className="text-xs text-slate-500 mb-1">
                            {hotel.locationInfo} · {hotel.ratingLabel}
                          </div>
                          <h3 className="text-lg font-bold text-slate-900">{hotel.name}</h3>
                          <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                            {hotel.description}
                          </p>
                        </div>

                        {hotel.roomTypes && hotel.roomTypes.length > 0 && (
                          <div className="pt-3 border-t border-slate-100 space-y-2.5 flex-1">
                            <div className="text-xs font-semibold text-slate-700">
                              Sample Room Configurations
                            </div>
                            {hotel.roomTypes.map((room) => (
                              <div
                                key={room.id}
                                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4 py-2.5 border-b border-slate-100 last:border-0 text-sm"
                              >
                                <div>
                                  <div className="font-medium text-slate-900 flex items-center gap-1.5">
                                    <BedDouble className="w-3.5 h-3.5 text-[#059669]" />
                                    <span>{room.name}</span>
                                  </div>
                                  <div className="text-xs text-slate-500">
                                    {room.bedsPerRoom} bed{room.bedsPerRoom > 1 ? 's' : ''} per room · Up to {room.maxGuests} guests
                                  </div>
                                </div>
                                <div className="text-right shrink-0">
                                  <div className="font-mono font-bold text-slate-900 tabular-nums">
                                    {formatBDT(room.pricePerNight)}
                                  </div>
                                  <div className="text-[11px] text-slate-500">est. / room / night</div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </PublicLayout>
  );
}
