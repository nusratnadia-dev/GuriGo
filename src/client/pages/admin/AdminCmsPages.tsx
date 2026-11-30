import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { CmsMedia, CmsPage, CmsSection, CmsSectionType } from '../../../shared/types.ts';
import { AdminLayout } from '../../components/AdminLayout.tsx';
import { SafeImage } from '../../components/SafeImage.tsx';
import { apiRequest } from '../../lib/api.ts';

const SECTION_TYPES: CmsSectionType[] = [
  'HERO',
  'TEXT',
  'IMAGE',
  'IMAGE_TEXT',
  'DESTINATION_GRID',
  'FEATURE_GRID',
  'CTA',
  'FAQ',
  'STATISTICS',
];

function defaultContentForType(type: CmsSectionType, title: string): Record<string, any> {
  switch (type) {
    case 'HERO':
      return {
        heading: title,
        description: 'Write a clear Bangladesh travel headline and subtitle.',
        buttonText: 'Start Planning',
        buttonUrl: '/dashboard/plan-trip',
        backgroundImage: '/src/assets/images/hero_bangladesh_travel_1795635933532.jpg',
      };
    case 'DESTINATION_GRID':
      return { heading: title, subheading: 'Curated destinations.', mode: 'ALL', limit: 4 };
    case 'FEATURE_GRID':
      return {
        heading: title,
        subheading: 'Key platform benefits.',
        items: [{ step: '01', title: 'Feature Title', description: 'Concise description.' }],
      };
    case 'CTA':
      return {
        heading: title,
        description: 'Encourage visitors to plan their trip.',
        buttonText: 'Plan a Trip',
        buttonUrl: '/dashboard/plan-trip',
      };
    case 'FAQ':
      return {
        heading: title,
        items: [{ question: 'Sample question?', answer: 'Clear answer.' }],
      };
    case 'STATISTICS':
      return {
        heading: title,
        items: [{ value: '8', label: 'Destinations' }],
      };
    case 'IMAGE':
      return {
        imageUrl: '/src/assets/images/dest_coxs_bazar_1795635934610.jpg',
        caption: 'Image caption',
      };
    case 'IMAGE_TEXT':
      return {
        heading: title,
        body: 'Describe this travel story or guide.',
        imageUrl: '/src/assets/images/dest_sylhet_tea_1795635936500.jpg',
        imageAlt: title,
      };
    default:
      return { heading: title, body: 'Enter editorial content here.' };
  }
}

// ============================================================================
// 1. CMS PAGES LIST
// ============================================================================
export function AdminCmsPagesList() {
  const [pages, setPages] = useState<Array<CmsPage & { sectionCount: number }>>([]);
  const [newTitle, setNewTitle] = useState('');
  const [newSlug, setNewSlug] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    const res = await apiRequest<{ items: any[] }>('/api/admin/cms/pages');
    setPages(res.items || []);
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await apiRequest<{ message: string }>('/api/admin/cms/pages', {
        method: 'POST',
        body: { title: newTitle, slug: newSlug || undefined },
      });
      setFeedback(res.message);
      setNewTitle('');
      setNewSlug('');
      load();
    } catch (err: any) {
      setError(err?.message);
    }
  };

  const togglePublish = async (p: CmsPage) => {
    setError(null);
    const endpoint =
      p.status === 'PUBLISHED'
        ? `/api/admin/cms/pages/${p.id}/unpublish`
        : `/api/admin/cms/pages/${p.id}/publish`;
    const res = await apiRequest<{ message: string }>(endpoint, { method: 'POST' });
    setFeedback(res.message);
    load();
  };

  return (
    <AdminLayout title="CMS Pages">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Dynamic CMS Page Builder
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Control the Homepage, About, Contact, and custom informational pages directly from the database—no source code edits required.
          </p>
        </div>

        {feedback && <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">{feedback}</div>}
        {error && <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">{error}</div>}

        <form onSubmit={handleCreate} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row gap-3 items-end">
          <div className="flex-1 w-full">
            <label className="block text-xs font-semibold text-slate-700 mb-1">New Page Title</label>
            <input
              type="text"
              required
              placeholder="e.g. Travel Safety Guidelines"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="w-full sm:w-56">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Slug (optional)</label>
            <input
              type="text"
              placeholder="travel-safety"
              value={newSlug}
              onChange={(e) => setNewSlug(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-semibold text-white bg-[#064E3B] whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Page</span>
          </button>
        </form>

        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-xs text-slate-500">
              <tr>
                <th className="py-3 px-4 font-semibold">Page</th>
                <th className="py-3 px-4 font-semibold">Public Route</th>
                <th className="py-3 px-4 font-semibold">Sections</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pages.map((p) => {
                const publicPath =
                  p.slug === 'home'
                    ? '/'
                    : p.slug === 'about' || p.slug === 'contact'
                    ? `/${p.slug}`
                    : `/pages/${p.slug}`;
                return (
                  <tr key={p.id} className="hover:bg-slate-50/60">
                    <td className="py-3.5 px-4 font-semibold text-slate-900">{p.title}</td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-600">{publicPath}</td>
                    <td className="py-3.5 px-4 font-mono text-xs tabular-nums">{p.sectionCount}</td>
                    <td className="py-3.5 px-4 text-xs font-semibold">
                      <span className={p.status === 'PUBLISHED' ? 'text-emerald-700' : 'text-amber-700'}>
                        {p.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-3 text-xs">
                      <Link
                        to={`/admin/cms/pages/${p.id}`}
                        className="font-semibold text-[#064E3B] hover:underline"
                      >
                        Edit Sections
                      </Link>
                      <Link
                        to={`${publicPath}?preview=1`}
                        className="font-semibold text-slate-600 hover:underline"
                      >
                        Preview
                      </Link>
                      <button
                        type="button"
                        onClick={() => togglePublish(p)}
                        className="font-semibold text-slate-800 hover:underline"
                      >
                        {p.status === 'PUBLISHED' ? 'Unpublish' : 'Publish'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </AdminLayout>
  );
}

// ============================================================================
// 2. CMS STRUCTURED PAGE & HOMEPAGE BUILDER
// ============================================================================
export function AdminCmsPageEditor() {
  const { id } = useParams<{ id: string }>();
  const [page, setPage] = useState<CmsPage | null>(null);
  const [sections, setSections] = useState<CmsSection[]>([]);
  const [media, setMedia] = useState<CmsMedia[]>([]);
  const [newType, setNewType] = useState<CmsSectionType>('TEXT');
  const [newTitle, setNewTitle] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const [pRes, mRes] = await Promise.all([
      apiRequest<{ page: CmsPage }>(`/api/admin/cms/pages/${id}`),
      apiRequest<{ items: CmsMedia[] }>('/api/admin/media').catch(() => ({ items: [] })),
    ]);
    setPage(pRes.page);
    setSections(pRes.page.sections || []);
    setMedia(mRes.items || []);
  };

  useEffect(() => {
    load();
  }, [id]);

  const updateLocalSection = (secId: number, patch: Partial<CmsSection>) => {
    setSections((prev) => prev.map((s) => (s.id === secId ? { ...s, ...patch } : s)));
  };

  const updateSectionField = (secId: number, key: string, value: any) => {
    setSections((prev) =>
      prev.map((s) =>
        s.id === secId ? { ...s, draftContent: { ...s.draftContent, [key]: value } } : s
      )
    );
  };

  const saveSection = async (sec: CmsSection, publishNow: boolean) => {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await apiRequest<{ message: string }>(`/api/admin/cms/sections/${sec.id}`, {
        method: 'PUT',
        body: {
          title: sec.title,
          isVisible: sec.isVisible,
          draftContent: sec.draftContent,
          publishNow,
        },
      });
      setFeedback(res.message);
      load();
    } catch (err: any) {
      setError(err?.message);
    } finally {
      setBusy(false);
    }
  };

  const publishPage = async () => {
    if (!page) return;
    setBusy(true);
    setError(null);
    try {
      // Save any pending local drafts first, then publish entire page
      for (const s of sections) {
        await apiRequest(`/api/admin/cms/sections/${s.id}`, {
          method: 'PUT',
          body: { title: s.title, isVisible: s.isVisible, draftContent: s.draftContent, publishNow: false },
        });
      }
      const res = await apiRequest<{ message: string }>(`/api/admin/cms/pages/${page.id}/publish`, {
        method: 'POST',
      });
      setFeedback(res.message);
      load();
    } catch (err: any) {
      setError(err?.message);
    } finally {
      setBusy(false);
    }
  };

  const addSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!page || !newTitle.trim()) return;
    await apiRequest(`/api/admin/cms/pages/${page.id}/sections`, {
      method: 'POST',
      body: {
        sectionType: newType,
        title: newTitle.trim(),
        draftContent: defaultContentForType(newType, newTitle.trim()),
      },
    });
    setNewTitle('');
    setFeedback('New draft section added.');
    load();
  };

  const moveSection = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= sections.length) return;
    const copy = [...sections];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    setSections(copy);
    await apiRequest('/api/admin/cms/sections/reorder', {
      method: 'POST',
      body: { orderedIds: copy.map((s) => s.id) },
    });
    setFeedback('Section order saved.');
  };

  const deleteSection = async (secId: number) => {
    await apiRequest(`/api/admin/cms/sections/${secId}`, { method: 'DELETE' });
    setFeedback('Section removed.');
    load();
  };

  const publicUrl =
    page?.slug === 'home'
      ? '/'
      : page?.slug === 'about' || page?.slug === 'contact'
      ? `/${page.slug}`
      : `/pages/${page?.slug}`;

  return (
    <AdminLayout title={page ? `CMS: ${page.title}` : 'CMS Editor'}>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <Link
              to="/admin/cms/pages"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#064E3B] mb-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>All CMS Pages</span>
            </Link>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
              {page?.title || 'Loading...'}
            </h1>
            <div className="text-xs text-slate-500 mt-0.5">
              Route: <span className="font-mono">{publicUrl}</span> · Status: <strong>{page?.status}</strong>
            </div>
          </div>

          {page && (
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to={`${publicUrl}?preview=1`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Preview Draft</span>
              </Link>
              <button
                type="button"
                disabled={busy}
                onClick={publishPage}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#064E3B] hover:bg-[#065F46] disabled:opacity-50"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>{busy ? 'Publishing...' : 'Publish All Sections Live'}</span>
              </button>
            </div>
          )}
        </div>

        {feedback && (
          <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700" />
            <span>{feedback}</span>
          </div>
        )}
        {error && <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">{error}</div>}

        {/* Sections List */}
        <div className="space-y-5">
          {sections.map((sec, idx) => {
            const c = sec.draftContent || {};
            return (
              <div
                key={sec.id}
                className={`bg-white border rounded-xl p-6 space-y-4 ${
                  sec.isVisible ? 'border-slate-200' : 'border-dashed border-slate-300 opacity-75'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-xs font-semibold text-[#064E3B]">
                      {String(idx + 1).padStart(2, '0')} · {sec.sectionType}
                    </span>
                    <input
                      type="text"
                      value={sec.title}
                      onChange={(e) => updateLocalSection(sec.id, { title: e.target.value })}
                      className="text-sm font-bold text-slate-900 border-b border-transparent hover:border-slate-300 focus:border-[#064E3B] focus:outline-none px-1"
                    />
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveSection(idx, -1)}
                      title="Move up"
                      className="p-1.5 rounded border border-slate-200 hover:bg-slate-50 disabled:opacity-30"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === sections.length - 1}
                      onClick={() => moveSection(idx, 1)}
                      title="Move down"
                      className="p-1.5 rounded border border-slate-200 hover:bg-slate-50 disabled:opacity-30"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => updateLocalSection(sec.id, { isVisible: !sec.isVisible })}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-200 text-xs font-medium hover:bg-slate-50"
                    >
                      {sec.isVisible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      <span>{sec.isVisible ? 'Visible' : 'Hidden'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteSection(sec.id)}
                      title="Delete section"
                      className="p-1.5 rounded border border-red-200 text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Typed Field Editors per Section Type */}
                <div className="space-y-3">
                  {'heading' in c || sec.sectionType === 'HERO' || sec.sectionType === 'TEXT' || sec.sectionType === 'CTA' || sec.sectionType === 'IMAGE_TEXT' || sec.sectionType === 'DESTINATION_GRID' || sec.sectionType === 'FEATURE_GRID' || sec.sectionType === 'FAQ' || sec.sectionType === 'STATISTICS' ? (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Heading</label>
                      <input
                        type="text"
                        value={c.heading || ''}
                        onChange={(e) => updateSectionField(sec.id, 'heading', e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
                      />
                    </div>
                  ) : null}

                  {(sec.sectionType === 'HERO' || sec.sectionType === 'CTA') && (
                    <>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
                        <textarea
                          rows={2}
                          value={c.description || ''}
                          onChange={(e) => updateSectionField(sec.id, 'description', e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Primary Button Text</label>
                          <input
                            type="text"
                            value={c.buttonText || ''}
                            onChange={(e) => updateSectionField(sec.id, 'buttonText', e.target.value)}
                            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Primary Button URL</label>
                          <input
                            type="text"
                            value={c.buttonUrl || ''}
                            onChange={(e) => updateSectionField(sec.id, 'buttonUrl', e.target.value)}
                            className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                          />
                        </div>
                      </div>
                    </>
                  )}

                  {sec.sectionType === 'HERO' && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Hero Background Image
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={c.backgroundImage || ''}
                          onChange={(e) => updateSectionField(sec.id, 'backgroundImage', e.target.value)}
                          className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg"
                        />
                        {media.length > 0 && (
                          <select
                            value=""
                            onChange={(e) => e.target.value && updateSectionField(sec.id, 'backgroundImage', e.target.value)}
                            className="px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                          >
                            <option value="">Choose from Media...</option>
                            {media.map((m) => (
                              <option key={m.id} value={m.fileUrl}>{m.title}</option>
                            ))}
                          </select>
                        )}
                      </div>
                    </div>
                  )}

                  {(sec.sectionType === 'TEXT' || sec.sectionType === 'IMAGE_TEXT') && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Body Copy</label>
                      <textarea
                        rows={3}
                        value={c.body || ''}
                        onChange={(e) => updateSectionField(sec.id, 'body', e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                      />
                    </div>
                  )}

                  {(sec.sectionType === 'IMAGE' || sec.sectionType === 'IMAGE_TEXT') && (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Image URL"
                        value={c.imageUrl || ''}
                        onChange={(e) => updateSectionField(sec.id, 'imageUrl', e.target.value)}
                        className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg"
                      />
                      {media.length > 0 && (
                        <select
                          value=""
                          onChange={(e) => e.target.value && updateSectionField(sec.id, 'imageUrl', e.target.value)}
                          className="px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                        >
                          <option value="">Pick Media...</option>
                          {media.map((m) => (
                            <option key={m.id} value={m.fileUrl}>{m.title}</option>
                          ))}
                        </select>
                      )}
                    </div>
                  )}

                  {sec.sectionType === 'DESTINATION_GRID' && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <input
                        type="text"
                        placeholder="Subheading"
                        value={c.subheading || ''}
                        onChange={(e) => updateSectionField(sec.id, 'subheading', e.target.value)}
                        className="sm:col-span-2 px-3 py-2 text-sm border border-slate-200 rounded-lg"
                      />
                      <select
                        value={c.mode || 'ALL'}
                        onChange={(e) => updateSectionField(sec.id, 'mode', e.target.value)}
                        className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                      >
                        <option value="FEATURED">Featured Only</option>
                        <option value="POPULAR">Popular Only</option>
                        <option value="ALL">All Published</option>
                      </select>
                    </div>
                  )}

                  {(sec.sectionType === 'FEATURE_GRID' || sec.sectionType === 'FAQ' || sec.sectionType === 'STATISTICS') && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Structured Items JSON
                      </label>
                      <textarea
                        rows={4}
                        value={JSON.stringify(c.items || [], null, 2)}
                        onChange={(e) => {
                          try {
                            const parsed = JSON.parse(e.target.value);
                            if (Array.isArray(parsed)) updateSectionField(sec.id, 'items', parsed);
                          } catch {
                            // wait until valid JSON
                          }
                        }}
                        className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                      />
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => saveSection(sec, false)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 border border-slate-200 hover:bg-slate-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Draft</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => saveSection(sec, true)}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#064E3B] hover:bg-[#065F46]"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>Save & Publish Live</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Add Section Form */}
        <form onSubmit={addSection} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row gap-3 items-end">
          <div className="w-full sm:w-52">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Section Type</label>
            <select
              value={newType}
              onChange={(e) => setNewType(e.target.value as CmsSectionType)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              {SECTION_TYPES.map((t) => (
                <option key={t} value={t}>{t.replace('_', ' ')}</option>
              ))}
            </select>
          </div>
          <div className="flex-1 w-full">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Section Title</label>
            <input
              type="text"
              required
              placeholder="e.g. Seasonal Travel Notice"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-semibold text-white bg-[#064E3B] whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Section</span>
          </button>
        </form>
      </div>
    </AdminLayout>
  );
}

// ============================================================================
// 3. MEDIA LIBRARY
// ============================================================================
export function AdminMediaLibraryPage() {
  const [items, setItems] = useState<CmsMedia[]>([]);
  const [search, setSearch] = useState('');
  const [title, setTitle] = useState('');
  const [altText, setAltText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    const params = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
    const res = await apiRequest<{ items: CmsMedia[] }>(`/api/admin/media${params}`);
    setItems(res.items || []);
  };

  useEffect(() => {
    load();
  }, [search]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setUploading(true);
    setError(null);
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      if (title.trim()) fd.append('title', title.trim());
      if (altText.trim()) fd.append('altText', altText.trim());
      const res = await apiRequest<{ message: string }>('/api/admin/media', {
        method: 'POST',
        body: fd,
        isFormData: true,
      });
      setFeedback(res.message);
      setTitle('');
      setAltText('');
      setFile(null);
      load();
    } catch (err: any) {
      setError(err?.message || 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (id: number) => {
    setError(null);
    setFeedback(null);
    try {
      const res = await apiRequest<{ message: string }>(`/api/admin/media/${id}`, { method: 'DELETE' });
      setFeedback(res.message);
      load();
    } catch (err: any) {
      setError(err?.message || 'Cannot delete referenced media.');
    }
  };

  return (
    <AdminLayout title="Media Library">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Media Library</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Upload verified JPEG, PNG, or WebP images (validated by file signature bytes, max 5MB). Actively referenced images are protected from accidental deletion.
          </p>
        </div>

        {feedback && <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">{feedback}</div>}
        {error && <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">{error}</div>}

        <form onSubmit={handleUpload} className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Image File</label>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              required
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-emerald-50 file:text-[#064E3B]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Title</label>
            <input
              type="text"
              placeholder="e.g. Nilgiri Morning View"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Alt Text</label>
            <input
              type="text"
              placeholder="Accessible image description"
              value={altText}
              onChange={(e) => setAltText(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <button
            type="submit"
            disabled={uploading || !file}
            className="inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-lg text-xs font-semibold text-white bg-[#064E3B] disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{uploading ? 'Verifying & Uploading...' : 'Upload Image'}</span>
          </button>
        </form>

        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search media by title or alt text..."
          className="w-full max-w-sm px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {items.map((m) => (
            <div key={m.id} className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
              <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                <SafeImage src={m.fileUrl} alt={m.altText} className="w-full h-full object-cover" />
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-slate-900 truncate">{m.title}</div>
                  <div className="text-[11px] text-slate-500 truncate">{m.altText}</div>
                  <div className="font-mono text-[10px] text-slate-400 truncate mt-1">{m.fileUrl}</div>
                </div>
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(m.fileUrl);
                      setFeedback(`Copied ${m.fileUrl}`);
                    }}
                    className="font-semibold text-[#064E3B] hover:underline"
                  >
                    Copy URL
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(m.id)}
                    className="text-red-700 hover:underline"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </AdminLayout>
  );
}
