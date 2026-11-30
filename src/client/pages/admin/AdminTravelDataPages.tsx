import { Plus, Trash2 } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import type {
  Destination,
  Hotel,
  RoomType,
  TransportCategory,
  TransportCompany,
  TransportOption,
} from '../../../shared/types.ts';
import { AdminLayout } from '../../components/AdminLayout.tsx';
import { SafeImage } from '../../components/SafeImage.tsx';
import { apiRequest, formatBDT } from '../../lib/api.ts';

// ============================================================================
// 1. DESTINATIONS CRUD
// ============================================================================
export function AdminDestinationsPage() {
  const [items, setItems] = useState<Array<Destination & { tripCount: number; hotelCount: number }>>([]);
  const [media, setMedia] = useState<Array<{ id: number; title: string; fileUrl: string }>>([]);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState({
    name: '',
    slug: '',
    division: 'Chattogram Division',
    shortDescription: '',
    description: '',
    locationInfo: '',
    imageUrl: '',
    isFeatured: false,
    isPopular: false,
    status: 'PUBLISHED' as 'DRAFT' | 'PUBLISHED' | 'ARCHIVED',
  });
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const [dRes, mRes] = await Promise.all([
        apiRequest<{ items: any[] }>('/api/admin/destinations'),
        apiRequest<{ items: any[] }>('/api/admin/media').catch(() => ({ items: [] })),
      ]);
      setItems(dRes.items || []);
      setMedia(mRes.items || []);
      if (!form.imageUrl && mRes.items?.[0]?.fileUrl) {
        setForm((prev) => ({ ...prev, imageUrl: mRes.items[0].fileUrl }));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const startEdit = (d: Destination) => {
    setEditingId(d.id);
    setForm({
      name: d.name,
      slug: d.slug,
      division: d.division,
      shortDescription: d.shortDescription,
      description: d.description,
      locationInfo: d.locationInfo,
      imageUrl: d.imageUrl,
      isFeatured: d.isFeatured,
      isPopular: d.isPopular,
      status: d.status,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resetForm = () => {
    setEditingId(null);
    setForm({
      name: '',
      slug: '',
      division: 'Chattogram Division',
      shortDescription: '',
      description: '',
      locationInfo: '',
      imageUrl: media[0]?.fileUrl || '',
      isFeatured: false,
      isPopular: false,
      status: 'PUBLISHED',
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      if (editingId) {
        const res = await apiRequest<{ message: string }>(`/api/admin/destinations/${editingId}`, {
          method: 'PUT',
          body: form,
        });
        setFeedback(res.message);
      } else {
        const res = await apiRequest<{ message: string }>('/api/admin/destinations', {
          method: 'POST',
          body: form,
        });
        setFeedback(res.message);
      }
      resetForm();
      load();
    } catch (err: any) {
      setError(err?.message || 'Save failed.');
    }
  };

  const handleDelete = async (id: number) => {
    setError(null);
    setFeedback(null);
    try {
      const res = await apiRequest<{ message: string }>(`/api/admin/destinations/${id}`, {
        method: 'DELETE',
      });
      setFeedback(res.message);
      load();
    } catch (err: any) {
      setError(err?.message || 'Delete failed.');
    }
  };

  return (
    <AdminLayout title="Destinations">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Bangladesh Destinations CMS
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Create, update, feature, publish, or archive domestic destinations. Deleting a referenced destination safely archives it to protect historical trips.
          </p>
        </div>

        {feedback && <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">{feedback}</div>}
        {error && <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">{error}</div>}

        <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">
              {editingId ? `Edit Destination #${editingId}` : 'Add New Bangladesh Destination'}
            </h2>
            {editingId && (
              <button type="button" onClick={resetForm} className="text-xs text-slate-500 hover:underline">
                Cancel Edit
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Destination Name</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Tanguar Haor"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Slug (auto if blank)</label>
              <input
                type="text"
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: e.target.value })}
                placeholder="tanguar-haor"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Division</label>
              <input
                type="text"
                required
                value={form.division}
                onChange={(e) => setForm({ ...form, division: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Location Info</label>
              <input
                type="text"
                required
                value={form.locationInfo}
                onChange={(e) => setForm({ ...form, locationInfo: e.target.value })}
                placeholder="District, Division, Bangladesh"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Image (Media Library or URL)</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={form.imageUrl}
                  onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                  className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
                {media.length > 0 && (
                  <select
                    onChange={(e) => e.target.value && setForm({ ...form, imageUrl: e.target.value })}
                    value=""
                    className="px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="">Pick Media...</option>
                    {media.map((m) => (
                      <option key={m.id} value={m.fileUrl}>
                        {m.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Short Description</label>
            <input
              type="text"
              required
              minLength={10}
              value={form.shortDescription}
              onChange={(e) => setForm({ ...form, shortDescription: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Full Editorial Description</label>
            <textarea
              rows={3}
              required
              minLength={15}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-1 text-xs">
            <label className="inline-flex items-center gap-2 font-medium text-slate-700">
              <input
                type="checkbox"
                checked={form.isFeatured}
                onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
              />
              <span>Featured on Homepage</span>
            </label>
            <label className="inline-flex items-center gap-2 font-medium text-slate-700">
              <input
                type="checkbox"
                checked={form.isPopular}
                onChange={(e) => setForm({ ...form, isPopular: e.target.checked })}
              />
              <span>Popular Collection</span>
            </label>
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value as any })}
              className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="PUBLISHED">Published</option>
              <option value="DRAFT">Draft</option>
              <option value="ARCHIVED">Archived</option>
            </select>
            <button
              type="submit"
              className="ml-auto px-5 py-2 rounded-lg text-xs font-semibold text-white bg-[#064E3B] hover:bg-[#065F46]"
            >
              {editingId ? 'Save Changes' : 'Create Destination'}
            </button>
          </div>
        </form>

        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-xs text-slate-500">
              <tr>
                <th className="py-3 px-4 font-semibold">Destination</th>
                <th className="py-3 px-4 font-semibold">Division</th>
                <th className="py-3 px-4 font-semibold">Flags</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Hotels / Trips</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={6} className="py-8 text-center text-xs text-slate-500">Loading...</td></tr>
              ) : (
                items.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4 flex items-center gap-3">
                      <SafeImage src={d.imageUrl} alt={d.name} className="w-12 h-9 rounded object-cover shrink-0" />
                      <div>
                        <div className="font-semibold text-slate-900">{d.name}</div>
                        <div className="font-mono text-[11px] text-slate-500">/{d.slug}</div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">{d.division}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {[d.isFeatured && 'Featured', d.isPopular && 'Popular'].filter(Boolean).join(' · ') || 'Standard'}
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold">{d.status}</td>
                    <td className="py-3 px-4 font-mono text-xs text-right tabular-nums">
                      {d.hotelCount} / {d.tripCount}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-3 text-xs">
                      <button type="button" onClick={() => startEdit(d)} className="font-semibold text-[#064E3B] hover:underline">
                        Edit
                      </button>
                      <button type="button" onClick={() => handleDelete(d.id)} className="font-semibold text-red-700 hover:underline">
                        Archive / Delete
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </AdminLayout>
  );
}

// ============================================================================
// 2. TRANSPORT CMS
// ============================================================================
export function AdminTransportPage() {
  const [companies, setCompanies] = useState<TransportCompany[]>([]);
  const [options, setOptions] = useState<TransportOption[]>([]);
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [newComp, setNewComp] = useState({ name: '', category: 'BUS' as TransportCategory, description: '' });
  const [editingId, setEditingId] = useState<number | null>(null);
  const [optForm, setOptForm] = useState({
    companyId: 0,
    sourceCity: 'Dhaka',
    destinationId: 0,
    category: 'BUS' as TransportCategory,
    routeName: '',
    estimatedPrice: 1000,
    durationText: '8h 00m',
    description: '',
    isActive: true,
  });
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    const [trRes, dRes] = await Promise.all([
      apiRequest<{ companies: TransportCompany[]; options: TransportOption[] }>('/api/admin/transport'),
      apiRequest<{ items: Destination[] }>('/api/admin/destinations'),
    ]);
    setCompanies(trRes.companies || []);
    setOptions(trRes.options || []);
    setDestinations(dRes.items || []);
    setOptForm((prev) => ({
      ...prev,
      companyId: prev.companyId || trRes.companies?.[0]?.id || 0,
      destinationId: prev.destinationId || dRes.items?.[0]?.id || 0,
    }));
  };

  useEffect(() => {
    load();
  }, []);

  const addCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await apiRequest<{ message: string }>('/api/admin/transport-companies', {
        method: 'POST',
        body: newComp,
      });
      setFeedback(res.message);
      setNewComp({ name: '', category: 'BUS', description: '' });
      load();
    } catch (err: any) {
      setError(err?.message);
    }
  };

  const saveOption = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      if (editingId) {
        const res = await apiRequest<{ message: string }>(`/api/admin/transport/${editingId}`, {
          method: 'PUT',
          body: optForm,
        });
        setFeedback(res.message);
      } else {
        const res = await apiRequest<{ message: string }>('/api/admin/transport', {
          method: 'POST',
          body: optForm,
        });
        setFeedback(res.message);
      }
      setEditingId(null);
      setOptForm((prev) => ({ ...prev, routeName: '', estimatedPrice: 1000, description: '' }));
      load();
    } catch (err: any) {
      setError(err?.message);
    }
  };

  const deactivateOption = async (id: number) => {
    await apiRequest(`/api/admin/transport/${id}`, { method: 'DELETE' });
    setFeedback('Sample transport route deactivated.');
    load();
  };

  return (
    <AdminLayout title="Transport">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Sample Transport CMS</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Manage Bangladesh domestic Bus, Train, and Airplane operators and sample estimated ticket prices.
          </p>
        </div>

        {feedback && <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">{feedback}</div>}
        {error && <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">{error}</div>}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={addCompany} className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-3 h-fit">
            <h2 className="text-sm font-bold text-slate-900">Add Transport Operator</h2>
            <input
              type="text"
              required
              placeholder="Operator Name (e.g. Ena Transport)"
              value={newComp.name}
              onChange={(e) => setNewComp({ ...newComp, name: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
            <select
              value={newComp.category}
              onChange={(e) => setNewComp({ ...newComp, category: e.target.value as TransportCategory })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="BUS">Bus</option>
              <option value="TRAIN">Train</option>
              <option value="AIRPLANE">Airplane</option>
            </select>
            <input
              type="text"
              placeholder="Short description"
              value={newComp.description}
              onChange={(e) => setNewComp({ ...newComp, description: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
            <button type="submit" className="w-full py-2 rounded-lg text-xs font-semibold text-white bg-[#064E3B]">
              Add Operator
            </button>
          </form>

          <form onSubmit={saveOption} className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">
                {editingId ? `Edit Sample Route #${editingId}` : 'Add Sample Transport Route'}
              </h2>
              {editingId && (
                <button type="button" onClick={() => setEditingId(null)} className="text-xs text-slate-500">
                  Cancel
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                value={optForm.companyId}
                onChange={(e) => {
                  const cid = Number(e.target.value);
                  const found = companies.find((c) => c.id === cid);
                  setOptForm({ ...optForm, companyId: cid, category: found?.category || optForm.category });
                }}
                className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>{c.name} ({c.category})</option>
                ))}
              </select>
              <input
                type="text"
                required
                placeholder="Source City (e.g. Dhaka)"
                value={optForm.sourceCity}
                onChange={(e) => setOptForm({ ...optForm, sourceCity: e.target.value })}
                className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
              <select
                value={optForm.destinationId}
                onChange={(e) => setOptForm({ ...optForm, destinationId: Number(e.target.value) })}
                className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {destinations.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                placeholder="Route / Class Label"
                value={optForm.routeName}
                onChange={(e) => setOptForm({ ...optForm, routeName: e.target.value })}
                className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
              <input
                type="number"
                required
                min={50}
                placeholder="Estimated Price (BDT)"
                value={optForm.estimatedPrice}
                onChange={(e) => setOptForm({ ...optForm, estimatedPrice: Number(e.target.value) })}
                className="px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
              <input
                type="text"
                required
                placeholder="Duration (e.g. 6h 30m)"
                value={optForm.durationText}
                onChange={(e) => setOptForm({ ...optForm, durationText: e.target.value })}
                className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div className="flex items-center justify-between gap-4">
              <label className="inline-flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={optForm.isActive}
                  onChange={(e) => setOptForm({ ...optForm, isActive: e.target.checked })}
                />
                <span>Active on Trip Planner</span>
              </label>
              <button type="submit" className="px-5 py-2 rounded-lg text-xs font-semibold text-white bg-[#064E3B]">
                {editingId ? 'Save Route' : 'Add Sample Route'}
              </button>
            </div>
          </form>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-xs text-slate-500">
              <tr>
                <th className="py-3 px-4 font-semibold">Operator & Route</th>
                <th className="py-3 px-4 font-semibold">Origin → Destination</th>
                <th className="py-3 px-4 font-semibold">Category</th>
                <th className="py-3 px-4 font-semibold text-right">Est. Ticket (BDT)</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {options.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50/60">
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-900">{t.companyName}</div>
                    <div className="text-xs text-slate-500">{t.routeName} · {t.durationText}</div>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-700">{t.sourceCity} → {t.destinationName}</td>
                  <td className="py-3 px-4 font-mono text-xs">{t.category}</td>
                  <td className="py-3 px-4 font-mono font-bold text-right tabular-nums">{formatBDT(t.estimatedPrice)}</td>
                  <td className="py-3 px-4 text-xs font-semibold">
                    <span className={t.isActive ? 'text-emerald-700' : 'text-slate-400'}>
                      {t.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap space-x-3 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(t.id);
                        setOptForm({
                          companyId: t.companyId,
                          sourceCity: t.sourceCity,
                          destinationId: t.destinationId,
                          category: t.category,
                          routeName: t.routeName,
                          estimatedPrice: t.estimatedPrice,
                          durationText: t.durationText,
                          description: t.description || '',
                          isActive: t.isActive,
                        });
                      }}
                      className="font-semibold text-[#064E3B] hover:underline"
                    >
                      Edit
                    </button>
                    {t.isActive && (
                      <button type="button" onClick={() => deactivateOption(t.id)} className="text-red-700 hover:underline">
                        Deactivate
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AdminLayout>
  );
}

// ============================================================================
// 3. HOTELS & ROOM TYPES CMS
// ============================================================================
export function AdminHotelsPage() {
  const [hotels, setHotels] = useState<Hotel[]>([]);
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [media, setMedia] = useState<Array<{ id: number; title: string; fileUrl: string }>>([]);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState({
    destinationId: 0,
    name: '',
    locationInfo: '',
    description: '',
    imageUrl: '',
    ratingLabel: '4-Star Sample',
    isActive: true,
  });
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    const [hRes, dRes, mRes] = await Promise.all([
      apiRequest<{ hotels: Hotel[] }>('/api/admin/hotels'),
      apiRequest<{ items: Destination[] }>('/api/admin/destinations'),
      apiRequest<{ items: any[] }>('/api/admin/media').catch(() => ({ items: [] })),
    ]);
    setHotels(hRes.hotels || []);
    setDestinations(dRes.items || []);
    setMedia(mRes.items || []);
    setForm((prev) => ({
      ...prev,
      destinationId: prev.destinationId || dRes.items?.[0]?.id || 0,
      imageUrl: prev.imageUrl || mRes.items?.[mRes.items.length - 1]?.fileUrl || '',
    }));
  };

  useEffect(() => {
    load();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = editingId
        ? await apiRequest<{ message: string }>(`/api/admin/hotels/${editingId}`, { method: 'PUT', body: form })
        : await apiRequest<{ message: string }>('/api/admin/hotels', { method: 'POST', body: form });
      setFeedback(res.message);
      setEditingId(null);
      setForm((prev) => ({ ...prev, name: '', locationInfo: '', description: '' }));
      load();
    } catch (err: any) {
      setError(err?.message);
    }
  };

  return (
    <AdminLayout title="Hotels">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Sample Hotels CMS</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Manage destination hotels shown during trip planning. Configure room rates in Room Types.
          </p>
        </div>

        {feedback && <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">{feedback}</div>}
        {error && <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">{error}</div>}

        <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-sm font-bold text-slate-900">{editingId ? `Edit Hotel #${editingId}` : 'Add Sample Hotel'}</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <select
              value={form.destinationId}
              onChange={(e) => setForm({ ...form, destinationId: Number(e.target.value) })}
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              {destinations.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            <input
              type="text"
              required
              placeholder="Hotel Name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
            <input
              type="text"
              required
              placeholder="Location Info"
              value={form.locationInfo}
              onChange={(e) => setForm({ ...form, locationInfo: e.target.value })}
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="flex gap-2">
              <input
                type="text"
                required
                placeholder="Image URL"
                value={form.imageUrl}
                onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
              {media.length > 0 && (
                <select
                  value=""
                  onChange={(e) => e.target.value && setForm({ ...form, imageUrl: e.target.value })}
                  className="px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="">Media...</option>
                  {media.map((m) => <option key={m.id} value={m.fileUrl}>{m.title}</option>)}
                </select>
              )}
            </div>
            <input
              type="text"
              required
              placeholder="Rating Label (e.g. 4-Star Sample)"
              value={form.ratingLabel}
              onChange={(e) => setForm({ ...form, ratingLabel: e.target.value })}
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <textarea
            rows={2}
            required
            placeholder="Hotel description"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
          <div className="flex items-center justify-between">
            <label className="inline-flex items-center gap-2 text-xs">
              <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
              <span>Active</span>
            </label>
            <button type="submit" className="px-5 py-2 rounded-lg text-xs font-semibold text-white bg-[#064E3B]">
              {editingId ? 'Save Hotel' : 'Add Hotel'}
            </button>
          </div>
        </form>

        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-xs text-slate-500">
              <tr>
                <th className="py-3 px-4 font-semibold">Hotel</th>
                <th className="py-3 px-4 font-semibold">Destination</th>
                <th className="py-3 px-4 font-semibold">Category</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {hotels.map((h) => (
                <tr key={h.id}>
                  <td className="py-3 px-4 font-semibold text-slate-900">
                    <div>{h.name}</div>
                    <div className="text-xs font-normal text-slate-500">{h.locationInfo}</div>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-700">{h.destinationName}</td>
                  <td className="py-3 px-4 text-xs text-slate-600">{h.ratingLabel}</td>
                  <td className="py-3 px-4 text-xs font-semibold">{h.isActive ? 'Active' : 'Inactive'}</td>
                  <td className="py-3 px-4 text-right text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(h.id);
                        setForm({
                          destinationId: h.destinationId,
                          name: h.name,
                          locationInfo: h.locationInfo,
                          description: h.description,
                          imageUrl: h.imageUrl,
                          ratingLabel: h.ratingLabel,
                          isActive: h.isActive,
                        });
                      }}
                      className="font-semibold text-[#064E3B] hover:underline"
                    >
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AdminLayout>
  );
}

export function AdminRoomTypesPage() {
  const [hotels, setHotels] = useState<Hotel[]>([]);
  const [rooms, setRooms] = useState<RoomType[]>([]);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState({
    hotelId: 0,
    name: '',
    bedsPerRoom: 2,
    maxGuests: 2,
    pricePerNight: 2500,
    description: '',
    isActive: true,
  });
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    const res = await apiRequest<{ hotels: Hotel[]; roomTypes: RoomType[] }>('/api/admin/hotels');
    setHotels(res.hotels || []);
    setRooms(res.roomTypes || []);
    setForm((prev) => ({ ...prev, hotelId: prev.hotelId || res.hotels?.[0]?.id || 0 }));
  };

  useEffect(() => {
    load();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = editingId
        ? await apiRequest<{ message: string }>(`/api/admin/room-types/${editingId}`, { method: 'PUT', body: form })
        : await apiRequest<{ message: string }>('/api/admin/room-types', { method: 'POST', body: form });
      setFeedback(res.message);
      setEditingId(null);
      setForm((prev) => ({ ...prev, name: '', description: '' }));
      load();
    } catch (err: any) {
      setError(err?.message);
    }
  };

  return (
    <AdminLayout title="Room Types">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Sample Room Types</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Configure room bed counts and estimated BDT rates per room per night.
          </p>
        </div>

        {feedback && <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">{feedback}</div>}
        {error && <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">{error}</div>}

        <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-sm font-bold text-slate-900">{editingId ? `Edit Room Type #${editingId}` : 'Add Sample Room Type'}</h2>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <select
              value={form.hotelId}
              onChange={(e) => setForm({ ...form, hotelId: Number(e.target.value) })}
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              {hotels.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
            </select>
            <input
              type="text"
              required
              placeholder="Room Name (e.g. Deluxe Twin)"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
            <input
              type="number"
              min={1}
              max={10}
              value={form.bedsPerRoom}
              onChange={(e) => setForm({ ...form, bedsPerRoom: Number(e.target.value) })}
              placeholder="Beds per room"
              className="px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
            />
            <input
              type="number"
              min={200}
              value={form.pricePerNight}
              onChange={(e) => setForm({ ...form, pricePerNight: Number(e.target.value) })}
              placeholder="Est. BDT / room / night"
              className="px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
            />
          </div>
          <div className="flex items-center justify-between">
            <label className="inline-flex items-center gap-2 text-xs">
              <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
              <span>Active</span>
            </label>
            <button type="submit" className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg text-xs font-semibold text-white bg-[#064E3B]">
              <Plus className="w-3.5 h-3.5" />
              <span>{editingId ? 'Save Room Type' : 'Add Room Type'}</span>
            </button>
          </div>
        </form>

        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-xs text-slate-500">
              <tr>
                <th className="py-3 px-4 font-semibold">Hotel</th>
                <th className="py-3 px-4 font-semibold">Room Type</th>
                <th className="py-3 px-4 font-semibold">Beds / Max Guests</th>
                <th className="py-3 px-4 font-semibold text-right">Est. BDT / Room / Night</th>
                <th className="py-3 px-4 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rooms.map((r) => (
                <tr key={r.id}>
                  <td className="py-3 px-4 text-xs font-medium text-slate-700">{r.hotelName}</td>
                  <td className="py-3 px-4 font-semibold text-slate-900">{r.name}</td>
                  <td className="py-3 px-4 font-mono text-xs tabular-nums">
                    {r.bedsPerRoom} bed{r.bedsPerRoom > 1 ? 's' : ''} · {r.maxGuests} guests
                  </td>
                  <td className="py-3 px-4 font-mono font-bold text-right tabular-nums">{formatBDT(r.pricePerNight)}</td>
                  <td className="py-3 px-4 text-right text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(r.id);
                        setForm({
                          hotelId: r.hotelId,
                          name: r.name,
                          bedsPerRoom: r.bedsPerRoom,
                          maxGuests: r.maxGuests,
                          pricePerNight: r.pricePerNight,
                          description: r.description || '',
                          isActive: r.isActive,
                        });
                      }}
                      className="font-semibold text-[#064E3B] hover:underline"
                    >
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AdminLayout>
  );
}
