import { ArrowDown, ArrowUp, Plus, Search, Trash2 } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import {
  ALL_ADMIN_PERMISSIONS,
  type AdminPermission,
  type AuditLogEntry,
  type FooterSetting,
  type NavigationItem,
  type PublicUser,
  type WebsiteSetting,
} from '../../../shared/types.ts';
import { AdminLayout } from '../../components/AdminLayout.tsx';
import { useSiteConfig } from '../../context/SiteConfigContext.tsx';
import { apiRequest } from '../../lib/api.ts';

// ============================================================================
// 1. NAVIGATION MANAGEMENT
// ============================================================================
export function AdminNavigationPage() {
  const { refreshSiteConfig } = useSiteConfig();
  const [items, setItems] = useState<Array<{ label: string; url: string; isEnabled: boolean }>>([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<{ items: NavigationItem[] }>('/api/admin/navigation').then((res) => {
      setItems(res.items.map((n) => ({ label: n.label, url: n.url, isEnabled: n.isEnabled })));
    });
  }, []);

  const move = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= items.length) return;
    const copy = [...items];
    const [m] = copy.splice(idx, 1);
    copy.splice(target, 0, m);
    setItems(copy);
  };

  const handleSave = async () => {
    setError(null);
    setFeedback(null);
    try {
      const res = await apiRequest<{ message: string }>('/api/admin/navigation', {
        method: 'PUT',
        body: { items },
      });
      await refreshSiteConfig();
      setFeedback(res.message);
    } catch (err: any) {
      setError(err?.message);
    }
  };

  return (
    <AdminLayout title="Navigation">
      <div className="max-w-3xl space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Navigation Menu</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Add, rename, reorder, or disable links in the public header bar.
          </p>
        </div>

        {feedback && <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">{feedback}</div>}
        {error && <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">{error}</div>}

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          {items.map((it, idx) => (
            <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center border-b border-slate-100 pb-3">
              <input
                type="text"
                value={it.label}
                onChange={(e) => {
                  const next = [...items];
                  next[idx].label = e.target.value;
                  setItems(next);
                }}
                placeholder="Label"
                className="sm:col-span-4 px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
              <input
                type="text"
                value={it.url}
                onChange={(e) => {
                  const next = [...items];
                  next[idx].url = e.target.value;
                  setItems(next);
                }}
                placeholder="/destinations"
                className="sm:col-span-4 px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
              <label className="sm:col-span-2 inline-flex items-center gap-1.5 text-xs">
                <input
                  type="checkbox"
                  checked={it.isEnabled}
                  onChange={(e) => {
                    const next = [...items];
                    next[idx].isEnabled = e.target.checked;
                    setItems(next);
                  }}
                />
                <span>Enabled</span>
              </label>
              <div className="sm:col-span-2 flex justify-end gap-1">
                <button type="button" onClick={() => move(idx, -1)} className="p-1.5 border border-slate-200 rounded">
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button type="button" onClick={() => move(idx, 1)} className="p-1.5 border border-slate-200 rounded">
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setItems(items.filter((_, i) => i !== idx))}
                  className="p-1.5 border border-red-200 text-red-700 rounded"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}

          <div className="pt-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setItems([...items, { label: 'New Link', url: '/', isEnabled: true }])}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-700 border border-slate-200 hover:bg-slate-50"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Navigation Item</span>
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-5 py-2 rounded-lg text-xs font-semibold text-white bg-[#064E3B] hover:bg-[#065F46]"
            >
              Save & Publish Menu
            </button>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}

// ============================================================================
// 2. FOOTER MANAGEMENT
// ============================================================================
export function AdminFooterPage() {
  const { refreshSiteConfig } = useSiteConfig();
  const [footer, setFooter] = useState<FooterSetting | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<{ footer: FooterSetting }>('/api/admin/footer').then((res) => setFooter(res.footer));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!footer) return;
    const res = await apiRequest<{ message: string }>('/api/admin/footer', {
      method: 'PUT',
      body: footer,
    });
    await refreshSiteConfig();
    setFeedback(res.message);
  };

  return (
    <AdminLayout title="Footer">
      <div className="max-w-3xl space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Footer Settings</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Update public footer description, contact information, copyright text, and visibility.
          </p>
        </div>

        {feedback && <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">{feedback}</div>}

        {footer && (
          <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Footer Description</label>
              <textarea
                rows={3}
                value={footer.description}
                onChange={(e) => setFooter({ ...footer, description: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Email</label>
                <input
                  type="email"
                  value={footer.contactEmail}
                  onChange={(e) => setFooter({ ...footer, contactEmail: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Phone</label>
                <input
                  type="text"
                  value={footer.contactPhone}
                  onChange={(e) => setFooter({ ...footer, contactPhone: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Office Address</label>
              <input
                type="text"
                value={footer.contactAddress}
                onChange={(e) => setFooter({ ...footer, contactAddress: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Copyright Line</label>
              <input
                type="text"
                value={footer.copyrightText}
                onChange={(e) => setFooter({ ...footer, copyrightText: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div className="flex items-center justify-between pt-2">
              <label className="inline-flex items-center gap-2 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={footer.isVisible}
                  onChange={(e) => setFooter({ ...footer, isVisible: e.target.checked })}
                />
                <span>Display Footer on Public Website</span>
              </label>
              <button type="submit" className="px-5 py-2 rounded-lg text-xs font-semibold text-white bg-[#064E3B]">
                Save Footer
              </button>
            </div>
          </form>
        )}
      </div>
    </AdminLayout>
  );
}

// ============================================================================
// 3. GLOBAL WEBSITE SETTINGS
// ============================================================================
export function AdminSettingsPage() {
  const { refreshSiteConfig } = useSiteConfig();
  const [settings, setSettings] = useState<WebsiteSetting | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<{ settings: WebsiteSetting }>('/api/admin/settings').then((res) =>
      setSettings(res.settings)
    );
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    const res = await apiRequest<{ message: string }>('/api/admin/settings', {
      method: 'PUT',
      body: settings,
    });
    await refreshSiteConfig();
    setFeedback(res.message);
  };

  return (
    <AdminLayout title="Website Settings">
      <div className="max-w-3xl space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Global Website Settings</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Manage brand name, tagline, contact details, and default SEO metadata across GhuriGo.
          </p>
        </div>

        {feedback && <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">{feedback}</div>}

        {settings && (
          <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Website Name</label>
                <input
                  type="text"
                  required
                  value={settings.siteName}
                  onChange={(e) => setSettings({ ...settings, siteName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tagline</label>
                <input
                  type="text"
                  value={settings.tagline}
                  onChange={(e) => setSettings({ ...settings, tagline: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Email</label>
                <input
                  type="email"
                  value={settings.contactEmail}
                  onChange={(e) => setSettings({ ...settings, contactEmail: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Phone</label>
                <input
                  type="text"
                  value={settings.contactPhone}
                  onChange={(e) => setSettings({ ...settings, contactPhone: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Default SEO Title</label>
              <input
                type="text"
                value={settings.defaultMetaTitle}
                onChange={(e) => setSettings({ ...settings, defaultMetaTitle: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Default SEO Description</label>
              <textarea
                rows={2}
                value={settings.defaultMetaDescription}
                onChange={(e) => setSettings({ ...settings, defaultMetaDescription: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div className="flex justify-end">
              <button type="submit" className="px-5 py-2 rounded-lg text-xs font-semibold text-white bg-[#064E3B]">
                Save Global Settings
              </button>
            </div>
          </form>
        )}
      </div>
    </AdminLayout>
  );
}

// ============================================================================
// 4. SUPER ADMIN ROLES & PERMISSIONS
// ============================================================================
export function AdminRolesPage() {
  const [admins, setAdmins] = useState<PublicUser[]>([]);
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    role: 'ADMIN' as 'ADMIN' | 'SUPER_ADMIN',
    permissions: ['dashboard.view', 'cms.manage'] as AdminPermission[],
  });
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      const res = await apiRequest<{ admins: PublicUser[] }>('/api/admin/roles/admins');
      setAdmins(res.admins || []);
    } catch (err: any) {
      setError(err?.message);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const toggleFormPerm = (p: AdminPermission) => {
    setForm((prev) => ({
      ...prev,
      permissions: prev.permissions.includes(p)
        ? prev.permissions.filter((x) => x !== p)
        : [...prev.permissions, p],
    }));
  };

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      const res = await apiRequest<{ message: string }>('/api/admin/roles/admins', {
        method: 'POST',
        body: {
          ...form,
          password: form.password.trim() || undefined,
        },
      });
      setFeedback(res.message);
      setForm({ fullName: '', email: '', password: '', role: 'ADMIN', permissions: ['dashboard.view'] });
      load();
    } catch (err: any) {
      setError(err?.message);
    }
  };

  const toggleAdminPerm = async (admin: PublicUser, perm: AdminPermission) => {
    const nextPerms = admin.permissions.includes(perm)
      ? admin.permissions.filter((p) => p !== perm)
      : [...admin.permissions, perm];
    await apiRequest(`/api/admin/roles/admins/${admin.id}`, {
      method: 'PUT',
      body: { role: admin.role, status: admin.status, permissions: nextPerms },
    });
    setFeedback(`Updated permissions for ${admin.email}.`);
    load();
  };

  const toggleAdminStatus = async (admin: PublicUser) => {
    const nextStatus = admin.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    await apiRequest(`/api/admin/roles/admins/${admin.id}`, {
      method: 'PUT',
      body: { role: admin.role, status: nextStatus, permissions: admin.permissions },
    });
    setFeedback(`Administrator ${admin.email} set to ${nextStatus}.`);
    load();
  };

  return (
    <AdminLayout title="Roles & Permissions">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Administrator Roles & Granular Permissions
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Super Admin Control: add or promote administrators by Gmail/email, grant or revoke module permissions, and manage active status.
          </p>
        </div>

        {feedback && <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">{feedback}</div>}
        {error && <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">{error}</div>}

        <form onSubmit={handleAddAdmin} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-sm font-bold text-slate-900">Add or Promote Administrator</h2>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <input
              type="text"
              required
              placeholder="Full Name"
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
            <input
              type="email"
              required
              placeholder="Gmail / Email Address"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
            <input
              type="password"
              placeholder="Password (if new account)"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
            <select
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value as any })}
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="ADMIN">ADMIN (Granular)</option>
              <option value="SUPER_ADMIN">SUPER_ADMIN (Full Access)</option>
            </select>
          </div>

          {form.role === 'ADMIN' && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-700">Granted Permissions</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                {ALL_ADMIN_PERMISSIONS.map((perm) => (
                  <label key={perm} className="inline-flex items-center gap-1.5 text-slate-700">
                    <input
                      type="checkbox"
                      checked={form.permissions.includes(perm)}
                      onChange={() => toggleFormPerm(perm)}
                    />
                    <span className="font-mono text-[11px]">{perm}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end">
            <button type="submit" className="px-5 py-2 rounded-lg text-xs font-semibold text-white bg-[#064E3B]">
              Save Administrator
            </button>
          </div>
        </form>

        <div className="space-y-4">
          {admins.map((a) => (
            <div key={a.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-bold text-slate-900">
                    {a.fullName} · <span className="font-mono text-xs text-[#064E3B]">{a.role}</span>
                  </div>
                  <div className="text-xs text-slate-500">
                    {a.email} · Status: <strong>{a.status}</strong>
                  </div>
                </div>
                {a.role !== 'SUPER_ADMIN' && (
                  <button
                    type="button"
                    onClick={() => toggleAdminStatus(a)}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 hover:bg-slate-50"
                  >
                    {a.status === 'ACTIVE' ? 'Disable Admin' : 'Reactivate Admin'}
                  </button>
                )}
              </div>

              {a.role === 'SUPER_ADMIN' ? (
                <div className="text-xs text-slate-500">
                  Super Admin holds full unrestricted access across all administrative and CMS modules.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2 pt-2 border-t border-slate-100 text-xs">
                  {ALL_ADMIN_PERMISSIONS.map((perm) => (
                    <label key={perm} className="inline-flex items-center gap-1.5 text-slate-700">
                      <input
                        type="checkbox"
                        checked={a.permissions.includes(perm)}
                        onChange={() => toggleAdminPerm(a, perm)}
                      />
                      <span className="font-mono text-[11px]">{perm}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </AdminLayout>
  );
}

// ============================================================================
// 5. AUDIT LOGS VIEWER
// ============================================================================
export function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const params = new URLSearchParams({ page: String(page), limit: '20' });
    if (search.trim()) params.set('search', search.trim());
    apiRequest<{ items: AuditLogEntry[]; total: number }>(`/api/admin/audit-logs?${params}`).then(
      (res) => {
        setLogs(res.items || []);
        setTotal(res.total || 0);
      }
    );
  }, [search, page]);

  return (
    <AdminLayout title="Audit Logs">
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Administrative Audit Logs</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Immutable trail of administrative updates across users, travel catalogs, CMS publishing, and permissions.
          </p>
        </div>

        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Filter by admin email, action, or resource..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
          />
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-slate-500">
              <tr>
                <th className="py-3 px-4 font-semibold">Timestamp</th>
                <th className="py-3 px-4 font-semibold">Administrator</th>
                <th className="py-3 px-4 font-semibold">Action</th>
                <th className="py-3 px-4 font-semibold">Resource</th>
                <th className="py-3 px-4 font-semibold">Metadata</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    No administrative actions logged yet.
                  </td>
                </tr>
              ) : (
                logs.map((l) => (
                  <tr key={l.id}>
                    <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap tabular-nums">
                      {String(l.createdAt).slice(0, 19).replace('T', ' ')}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900">{l.adminEmail}</td>
                    <td className="py-3 px-4 font-mono font-semibold text-[#064E3B]">{l.actionType}</td>
                    <td className="py-3 px-4 font-mono text-slate-700">
                      {l.resourceType}
                      {l.resourceId ? ` #${l.resourceId}` : ''}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-500 max-w-xs truncate">
                      {l.metadata ? JSON.stringify(l.metadata) : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-600">
          <span className="tabular-nums">Total: {total} events</span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-3 py-1.5 rounded border border-slate-200 bg-white disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page * 20 >= total}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1.5 rounded border border-slate-200 bg-white disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
