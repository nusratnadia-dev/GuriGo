import { ArrowRight, MapPin, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { PublicDestinationCard } from '../../components/CmsSectionRenderer.tsx';
import { PublicLayout } from '../../components/PublicLayout.tsx';
import { SafeImage } from '../../components/SafeImage.tsx';
import { apiRequest } from '../../lib/api.ts';

const DIVISIONS = [
  'ALL',
  'Chattogram Division',
  'Sylhet Division',
  'Khulna Division',
  'Barishal Division',
];

export function DestinationsPage() {
  const [items, setItems] = useState<PublicDestinationCard[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [division, setDivision] = useState('ALL');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const limit = 8;

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          page: String(page),
          limit: String(limit),
        });
        if (search.trim()) params.set('search', search.trim());
        if (division !== 'ALL') params.set('division', division);

        const data = await apiRequest<{ items: PublicDestinationCard[]; total: number }>(
          `/api/public/destinations?${params.toString()}`
        );
        if (!active) return;
        setItems(data.items || []);
        setTotal(data.total || 0);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [search, division, page]);

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <PublicLayout>
      <div className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
          <div className="max-w-2xl space-y-2">
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900">
              Explore Destinations in Bangladesh
            </h1>
            <p className="text-base text-slate-600">
              Browse domestic coastal beaches, hill valleys, tea gardens, and mangrove waterways with curated sample hotels and transport routes.
            </p>
          </div>

          <div className="flex flex-col md:flex-row gap-4 md:items-center justify-between">
            <div className="relative max-w-md w-full">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setPage(1);
                  setSearch(e.target.value);
                }}
                placeholder="Search destinations or divisions..."
                className="w-full pl-10 pr-4 py-2.5 text-sm bg-[#F8FAF9] border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-lg">
              {DIVISIONS.map((div) => (
                <button
                  key={div}
                  type="button"
                  onClick={() => {
                    setPage(1);
                    setDivision(div);
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    division === div
                      ? 'bg-white text-[#064E3B] shadow-xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {div === 'ALL' ? 'All Divisions' : div.replace(' Division', '')}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-80 rounded-xl bg-slate-200/70 animate-pulse" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
            <h2 className="text-lg font-bold text-slate-900">No destinations matched your filter</h2>
            <p className="text-sm text-slate-600">
              Try clearing your search term or selecting All Divisions.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setDivision('ALL');
                setPage(1);
              }}
              className="px-4 py-2 rounded-lg text-sm font-semibold text-white bg-[#064E3B]"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {items.map((dest) => (
                <article
                  key={dest.id}
                  className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col hover:border-emerald-700/40 transition-colors"
                >
                  <Link to={`/destinations/${dest.slug}`} className="block aspect-[4/3] overflow-hidden bg-slate-100">
                    <SafeImage
                      src={dest.imageUrl}
                      alt={dest.name}
                      fallbackTitle={dest.name}
                      className="w-full h-full object-cover hover:scale-[1.03] transition-transform duration-300"
                    />
                  </Link>
                  <div className="p-5 flex-1 flex flex-col">
                    <div className="text-xs text-slate-500 flex items-center gap-1.5 mb-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#059669]" />
                      <span>{dest.division}</span>
                    </div>
                    <h2 className="text-lg font-bold text-slate-900 mb-2">
                      <Link to={`/destinations/${dest.slug}`} className="hover:text-[#064E3B]">
                        {dest.name}
                      </Link>
                    </h2>
                    <p className="text-sm text-slate-600 leading-relaxed line-clamp-3 flex-1">
                      {dest.shortDescription}
                    </p>
                    <div className="mt-4 text-xs text-slate-500 tabular-nums">
                      {dest.hotelCount || 0} sample hotels · {dest.transportCount || 0} sample routes
                    </div>
                    <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between">
                      <Link
                        to={`/destinations/${dest.slug}`}
                        className="text-xs font-semibold text-slate-700 hover:text-[#064E3B]"
                      >
                        View Details
                      </Link>
                      <Link
                        to={`/dashboard/plan-trip?destinationId=${dest.id}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#064E3B] hover:text-[#047857]"
                      >
                        <span>Plan Trip</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>

            {totalPages > 1 && (
              <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-6 text-sm">
                <span className="text-slate-600 tabular-nums">
                  Page {page} of {totalPages} ({total} destinations)
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                    className="px-3.5 py-1.5 rounded-lg border border-slate-200 bg-white disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="px-3.5 py-1.5 rounded-lg border border-slate-200 bg-white disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </PublicLayout>
  );
}
