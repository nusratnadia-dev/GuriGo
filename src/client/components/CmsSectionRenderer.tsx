import { ArrowRight, ChevronDown, MapPin } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { CmsSectionType } from '../../shared/types.ts';
import { sanitizeHref } from '../lib/api.ts';
import { SafeImage } from './SafeImage.tsx';

export interface PublicCmsSection {
  id: number;
  sectionKey: string;
  sectionType: CmsSectionType;
  title: string;
  sortOrder: number;
  isVisible: boolean;
  status: string;
  content: Record<string, any>;
}

export interface PublicDestinationCard {
  id: number;
  name: string;
  slug: string;
  division: string;
  shortDescription: string;
  imageUrl: string;
  isFeatured: boolean;
  isPopular: boolean;
  hotelCount?: number;
  transportCount?: number;
}

function FaqBlock({ items }: { items: Array<{ question: string; answer: string }> }) {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  return (
    <div className="divide-y divide-slate-200 border-y border-slate-200">
      {items.map((item, idx) => {
        const isOpen = openIdx === idx;
        return (
          <div key={idx} className="py-5">
            <button
              type="button"
              onClick={() => setOpenIdx(isOpen ? null : idx)}
              className="w-full flex items-center justify-between gap-4 text-left"
            >
              <span className="text-base font-semibold text-slate-900">{item.question}</span>
              <ChevronDown
                className={`w-5 h-5 text-slate-500 shrink-0 transition-transform duration-150 ${
                  isOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
            {isOpen && (
              <p className="mt-3 text-sm text-slate-600 leading-relaxed max-w-3xl">
                {item.answer}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function CmsSectionRenderer({
  section,
  destinations = [],
}: {
  section: PublicCmsSection;
  destinations?: PublicDestinationCard[];
}) {
  const c = section.content || {};

  switch (section.sectionType) {
    case 'HERO': {
      return (
        <section className="relative bg-[#032B21] text-white overflow-hidden">
          <div className="absolute inset-0">
            <SafeImage
              src={c.backgroundImage}
              alt={c.heading || 'Explore Bangladesh with GhuriGo'}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/45 to-black/25" />
          </div>

          <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24 sm:py-32 lg:py-36">
            <div className="max-w-3xl space-y-6">
              <div className="text-xs font-medium tracking-wide text-emerald-200">
                Bangladesh Domestic Travel Planning · BDT Budget Estimation
              </div>
              <h1 className="text-3xl sm:text-5xl lg:text-[56px] font-extrabold tracking-tight leading-[1.08] text-white">
                {c.heading || 'Explore Bangladesh, Plan Smart, Travel Within Your Budget.'}
              </h1>
              {c.description && (
                <p className="text-base sm:text-lg text-slate-100/90 leading-relaxed max-w-2xl">
                  {c.description}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-4 pt-2">
                {c.buttonText && (
                  <Link
                    to={sanitizeHref(c.buttonUrl || '/dashboard/plan-trip')}
                    className="inline-flex items-center gap-2 px-6 py-3.5 rounded-lg text-sm font-semibold text-[#032B21] bg-white hover:bg-emerald-50 transition-colors whitespace-nowrap"
                  >
                    <span>{c.buttonText}</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                )}
                {c.secondaryButtonText && (
                  <Link
                    to={sanitizeHref(c.secondaryButtonUrl || '/destinations')}
                    className="inline-flex items-center gap-2 px-6 py-3.5 rounded-lg text-sm font-semibold text-white border border-white/40 hover:bg-white/10 transition-colors whitespace-nowrap"
                  >
                    {c.secondaryButtonText}
                  </Link>
                )}
              </div>
              {c.disclaimer && (
                <p className="text-xs text-slate-200/80 pt-3 max-w-xl">{c.disclaimer}</p>
              )}
            </div>
          </div>
        </section>
      );
    }

    case 'DESTINATION_GRID': {
      const mode = String(c.mode || 'ALL').toUpperCase();
      const limit = Number(c.limit || 6);
      let list = destinations;
      if (mode === 'FEATURED') list = destinations.filter((d) => d.isFeatured);
      else if (mode === 'POPULAR') list = destinations.filter((d) => d.isPopular);
      list = list.slice(0, limit);

      return (
        <section className="py-16 sm:py-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
              <div className="max-w-2xl space-y-2">
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                  {c.heading || section.title}
                </h2>
                {c.subheading && <p className="text-sm sm:text-base text-slate-600">{c.subheading}</p>}
              </div>
              <Link
                to="/destinations"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#064E3B] hover:text-[#047857] whitespace-nowrap"
              >
                <span>View all destinations</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            {list.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
                No published destinations found in this collection yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {list.map((dest) => (
                  <article
                    key={dest.id}
                    className="group bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col hover:border-emerald-700/40 transition-colors"
                  >
                    <Link to={`/destinations/${dest.slug}`} className="block aspect-[4/3] overflow-hidden bg-slate-100">
                      <SafeImage
                        src={dest.imageUrl}
                        alt={dest.name}
                        fallbackTitle={dest.name}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                    </Link>
                    <div className="p-5 flex-1 flex flex-col">
                      <div className="text-xs text-slate-500 flex items-center gap-1.5 mb-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#059669]" />
                        <span>{dest.division}</span>
                        {dest.hotelCount !== undefined && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{dest.hotelCount} sample hotels</span>
                          </>
                        )}
                      </div>
                      <h3 className="text-lg font-bold text-slate-900 mb-2">
                        <Link to={`/destinations/${dest.slug}`} className="hover:text-[#064E3B]">
                          {dest.name}
                        </Link>
                      </h3>
                      <p className="text-sm text-slate-600 leading-relaxed line-clamp-3 flex-1">
                        {dest.shortDescription}
                      </p>
                      <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-2">
                        <Link
                          to={`/destinations/${dest.slug}`}
                          className="text-xs font-semibold text-slate-700 hover:text-[#064E3B]"
                        >
                          View Details
                        </Link>
                        <Link
                          to={`/dashboard/plan-trip?destinationId=${dest.id}`}
                          className="text-xs font-semibold text-[#064E3B] hover:text-[#047857] inline-flex items-center gap-1"
                        >
                          <span>Plan Trip</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>
      );
    }

    case 'FEATURE_GRID': {
      const items = Array.isArray(c.items) ? c.items : [];
      return (
        <section className="py-16 sm:py-20 bg-white border-y border-slate-200/80">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl space-y-2 mb-12">
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                {c.heading || section.title}
              </h2>
              {c.subheading && <p className="text-sm sm:text-base text-slate-600">{c.subheading}</p>}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
              {items.map((item: any, idx: number) => (
                <div key={idx} className="space-y-3 pt-4 border-t border-slate-200">
                  <div className="font-mono text-sm font-semibold text-[#059669] tabular-nums">
                    {item.step || String(idx + 1).padStart(2, '0')}.
                  </div>
                  <h3 className="text-base font-bold text-slate-900">{item.title}</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{item.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      );
    }

    case 'STATISTICS': {
      const items = Array.isArray(c.items) ? c.items : [];
      return (
        <section className="py-16 bg-[#064E3B] text-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            {c.heading && (
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white mb-10">
                {c.heading}
              </h2>
            )}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-8">
              {items.map((item: any, idx: number) => (
                <div key={idx} className="space-y-1.5 border-t border-emerald-700/70 pt-4">
                  <div className="font-mono text-2xl sm:text-3xl font-bold tabular-nums text-white">
                    {item.value}
                  </div>
                  <div className="text-sm text-emerald-100/80">{item.label}</div>
                </div>
              ))}
            </div>
          </div>
        </section>
      );
    }

    case 'IMAGE_TEXT': {
      return (
        <section className="py-16 sm:py-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 min-h-[280px]">
              <SafeImage
                src={c.imageUrl}
                alt={c.imageAlt || c.heading || section.title}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="lg:col-span-6 flex flex-col justify-center space-y-4">
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                {c.heading || section.title}
              </h2>
              <p className="text-base text-slate-600 leading-relaxed whitespace-pre-line">
                {c.body || c.description}
              </p>
              {c.buttonText && (
                <div className="pt-2">
                  <Link
                    to={sanitizeHref(c.buttonUrl || '/destinations')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#064E3B] hover:bg-[#065F46]"
                  >
                    <span>{c.buttonText}</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              )}
            </div>
          </div>
        </section>
      );
    }

    case 'IMAGE': {
      return (
        <section className="py-12">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-3">
            <div className="aspect-[16/9] rounded-xl overflow-hidden border border-slate-200">
              <SafeImage
                src={c.imageUrl}
                alt={c.caption || section.title}
                className="w-full h-full object-cover"
              />
            </div>
            {c.caption && <p className="text-xs text-slate-500">{c.caption}</p>}
          </div>
        </section>
      );
    }

    case 'TEXT': {
      return (
        <section className="py-14">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              {c.heading || section.title}
            </h2>
            <p className="text-base text-slate-600 leading-relaxed whitespace-pre-line">
              {c.body || c.description}
            </p>
          </div>
        </section>
      );
    }

    case 'CTA': {
      return (
        <section className="py-16 sm:py-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-12 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
              <div className="max-w-2xl space-y-2.5">
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                  {c.heading || section.title}
                </h2>
                {c.description && (
                  <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                    {c.description}
                  </p>
                )}
              </div>
              {c.buttonText && (
                <Link
                  to={sanitizeHref(c.buttonUrl || '/register')}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-lg text-sm font-semibold text-white bg-[#064E3B] hover:bg-[#065F46] transition-colors whitespace-nowrap shrink-0"
                >
                  <span>{c.buttonText}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              )}
            </div>
          </div>
        </section>
      );
    }

    case 'FAQ': {
      const items = Array.isArray(c.items) ? c.items : [];
      return (
        <section className="py-16 sm:py-20 bg-white border-t border-slate-200/80">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 mb-8">
              {c.heading || section.title}
            </h2>
            <FaqBlock items={items} />
          </div>
        </section>
      );
    }

    default:
      return null;
  }
}
