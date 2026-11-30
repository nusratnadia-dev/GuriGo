import { CheckCircle2, Mail, MapPin, Phone } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  CmsSectionRenderer,
  type PublicCmsSection,
  type PublicDestinationCard,
} from '../../components/CmsSectionRenderer.tsx';
import { PublicLayout } from '../../components/PublicLayout.tsx';
import { useSiteConfig } from '../../context/SiteConfigContext.tsx';
import { apiRequest } from '../../lib/api.ts';

export function CmsDynamicPage({ forcedSlug }: { forcedSlug?: string }) {
  const { slug: paramSlug } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();
  const slug = (forcedSlug || paramSlug || '').toLowerCase();
  const isPreview = searchParams.get('preview') === '1';
  const { footer, settings } = useSiteConfig();

  const [pageTitle, setPageTitle] = useState('');
  const [sections, setSections] = useState<PublicCmsSection[]>([]);
  const [destinations, setDestinations] = useState<PublicDestinationCard[]>([]);
  const [previewBanner, setPreviewBanner] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  // Contact form state (used when slug === 'contact')
  const [contactForm, setContactForm] = useState({ name: '', email: '', subject: '', message: '' });
  const [contactSubmitting, setContactSubmitting] = useState(false);
  const [contactSuccess, setContactSuccess] = useState<string | null>(null);
  const [contactError, setContactError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setNotFound(false);
      try {
        const [pageData, destData] = await Promise.all([
          apiRequest<{
            title: string;
            sections: PublicCmsSection[];
            isPreview?: boolean;
          }>(`/api/public/pages/${slug}${isPreview ? '?preview=1' : ''}`),
          apiRequest<{ items: PublicDestinationCard[] }>('/api/public/destinations?limit=12'),
        ]);
        if (!active) return;
        setPageTitle(pageData.title);
        setSections(pageData.sections || []);
        setPreviewBanner(Boolean(pageData.isPreview));
        setDestinations(destData.items || []);
      } catch {
        if (active) setNotFound(true);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [slug, isPreview]);

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactError(null);
    setContactSuccess(null);
    setContactSubmitting(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/public/contact', {
        method: 'POST',
        body: contactForm,
      });
      setContactSuccess(res.message);
      setContactForm({ name: '', email: '', subject: '', message: '' });
    } catch (err: any) {
      setContactError(err?.message || 'Unable to submit message.');
    } finally {
      setContactSubmitting(false);
    }
  };

  return (
    <PublicLayout>
      {previewBanner && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 text-center text-xs font-medium text-amber-900">
          CMS Draft Preview Mode — Viewing unpublished draft for “{pageTitle}”.
        </div>
      )}

      {loading ? (
        <div className="max-w-5xl mx-auto px-4 py-20 space-y-6">
          <div className="h-60 rounded-2xl bg-slate-200/70 animate-pulse" />
          <div className="h-40 rounded-xl bg-slate-200/70 animate-pulse" />
        </div>
      ) : notFound ? (
        <div className="max-w-xl mx-auto px-4 py-24 text-center space-y-4">
          <h1 className="text-2xl font-bold text-slate-900">Page Not Found</h1>
          <p className="text-sm text-slate-600">
            The requested CMS page is either unpublished or does not exist.
          </p>
          <Link
            to="/"
            className="inline-block px-5 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#064E3B]"
          >
            Return Home
          </Link>
        </div>
      ) : (
        <>
          {sections.map((section) => (
            <CmsSectionRenderer
              key={section.id}
              section={section}
              destinations={destinations}
            />
          ))}

          {slug === 'contact' && (
            <section className="py-16 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
                <div className="lg:col-span-5 space-y-6">
                  <div>
                    <h2 className="text-2xl font-bold text-slate-900">Direct Contact Details</h2>
                    <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                      Reach our Bangladesh domestic travel editorial team regarding destination info, sample routes, or account assistance.
                    </p>
                  </div>
                  <div className="space-y-4 text-sm text-slate-700">
                    <div className="flex items-start gap-3">
                      <MapPin className="w-4 h-4 text-[#059669] mt-0.5 shrink-0" />
                      <span>{footer?.contactAddress || 'Dhanmondi, Dhaka 1209, Bangladesh'}</span>
                    </div>
                    <div className="flex items-start gap-3">
                      <Mail className="w-4 h-4 text-[#059669] mt-0.5 shrink-0" />
                      <span>{settings?.contactEmail || footer?.contactEmail || 'hello@ghurigo.com.bd'}</span>
                    </div>
                    <div className="flex items-start gap-3">
                      <Phone className="w-4 h-4 text-[#059669] mt-0.5 shrink-0" />
                      <span className="tabular-nums">
                        {settings?.contactPhone || footer?.contactPhone || '+880 1700-000000'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
                  <h3 className="text-lg font-bold text-slate-900 mb-5">Send a Message</h3>
                  {contactSuccess && (
                    <div className="mb-5 p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 flex items-center gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>{contactSuccess}</span>
                    </div>
                  )}
                  {contactError && (
                    <div className="mb-5 p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
                      {contactError}
                    </div>
                  )}
                  <form onSubmit={handleContactSubmit} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          Full Name
                        </label>
                        <input
                          type="text"
                          required
                          value={contactForm.name}
                          onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
                          className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          Email Address
                        </label>
                        <input
                          type="email"
                          required
                          value={contactForm.email}
                          onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                          className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Subject
                      </label>
                      <input
                        type="text"
                        required
                        value={contactForm.subject}
                        onChange={(e) => setContactForm({ ...contactForm, subject: e.target.value })}
                        className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Message
                      </label>
                      <textarea
                        rows={4}
                        required
                        minLength={10}
                        value={contactForm.message}
                        onChange={(e) => setContactForm({ ...contactForm, message: e.target.value })}
                        className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={contactSubmitting}
                      className="px-6 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#064E3B] hover:bg-[#065F46] disabled:opacity-50"
                    >
                      {contactSubmitting ? 'Sending...' : 'Submit Message'}
                    </button>
                  </form>
                </div>
              </div>
            </section>
          )}
        </>
      )}
    </PublicLayout>
  );
}
