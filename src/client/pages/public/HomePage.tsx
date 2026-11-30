import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CmsSectionRenderer,
  type PublicCmsSection,
  type PublicDestinationCard,
} from '../../components/CmsSectionRenderer.tsx';
import { PublicLayout } from '../../components/PublicLayout.tsx';
import { apiRequest } from '../../lib/api.ts';

export function HomePage() {
  const [searchParams] = useSearchParams();
  const isPreview = searchParams.get('preview') === '1';

  const [sections, setSections] = useState<PublicCmsSection[]>([]);
  const [destinations, setDestinations] = useState<PublicDestinationCard[]>([]);
  const [previewBanner, setPreviewBanner] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [pageData, destData] = await Promise.all([
          apiRequest<{ sections: PublicCmsSection[]; isPreview?: boolean }>(
            `/api/public/pages/home${isPreview ? '?preview=1' : ''}`
          ),
          apiRequest<{ items: PublicDestinationCard[] }>('/api/public/destinations?limit=12'),
        ]);
        if (!active) return;
        setSections(pageData.sections || []);
        setPreviewBanner(Boolean(pageData.isPreview));
        setDestinations(destData.items || []);
      } catch (err: any) {
        if (active) setError(err?.message || 'Unable to load homepage content.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [isPreview]);

  return (
    <PublicLayout>
      {previewBanner && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 text-center text-xs font-medium text-amber-900">
          CMS Draft Preview Mode — You are viewing unpublished draft changes as an authorized administrator.
        </div>
      )}

      {loading ? (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 space-y-6">
          <div className="h-72 rounded-2xl bg-slate-200/70 animate-pulse" />
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-6">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-64 rounded-xl bg-slate-200/70 animate-pulse" />
            ))}
          </div>
        </div>
      ) : error ? (
        <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-3">
          <h1 className="text-xl font-bold text-slate-900">Unable to load homepage</h1>
          <p className="text-sm text-slate-600">{error}</p>
        </div>
      ) : (
        <div>
          {sections.map((section) => (
            <CmsSectionRenderer
              key={section.id}
              section={section}
              destinations={destinations}
            />
          ))}
        </div>
      )}
    </PublicLayout>
  );
}
