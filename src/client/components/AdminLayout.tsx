import {
  Activity,
  BedDouble,
  Building2,
  Bus,
  CalendarCheck,
  Compass,
  ExternalLink,
  FileText,
  Image,
  LayoutDashboard,
  Link2,
  LogOut,
  Mail,
  MapPin,
  Menu,
  PanelBottom,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import React, { useState } from 'react';
import { Link, NavLink, Navigate, useNavigate } from 'react-router-dom';
import type { AdminPermission } from '../../shared/types.ts';
import { useAuth } from '../context/AuthContext.tsx';

interface AdminNavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: AdminPermission;
  superAdminOnly?: boolean;
  group: 'Operations' | 'Travel Data' | 'Dynamic CMS' | 'System';
}

const ADMIN_NAV: AdminNavItem[] = [
  { to: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard, permission: 'dashboard.view', group: 'Operations' },
  { to: '/admin/users', label: 'Users', icon: Users, permission: 'users.manage', group: 'Operations' },
  { to: '/admin/trips', label: 'Trips', icon: Compass, permission: 'trips.manage', group: 'Operations' },
  { to: '/admin/bookings', label: 'Bookings', icon: CalendarCheck, permission: 'bookings.manage', group: 'Operations' },
  { to: '/admin/destinations', label: 'Destinations', icon: MapPin, permission: 'destinations.manage', group: 'Travel Data' },
  { to: '/admin/transport', label: 'Transport', icon: Bus, permission: 'transport.manage', group: 'Travel Data' },
  { to: '/admin/hotels', label: 'Hotels', icon: Building2, permission: 'hotels.manage', group: 'Travel Data' },
  { to: '/admin/room-types', label: 'Room Types', icon: BedDouble, permission: 'hotels.manage', group: 'Travel Data' },
  { to: '/admin/cms/pages', label: 'CMS Pages & Home', icon: FileText, permission: 'cms.manage', group: 'Dynamic CMS' },
  { to: '/admin/cms/media', label: 'Media Library', icon: Image, permission: 'media.manage', group: 'Dynamic CMS' },
  { to: '/admin/navigation', label: 'Navigation', icon: Link2, permission: 'navigation.manage', group: 'Dynamic CMS' },
  { to: '/admin/footer', label: 'Footer', icon: PanelBottom, permission: 'footer.manage', group: 'Dynamic CMS' },
  { to: '/admin/settings', label: 'Website Settings', icon: Settings, permission: 'settings.manage', group: 'System' },
  { to: '/admin/email-settings', label: 'Email Gateway Settings', icon: Mail, permission: 'settings.manage', group: 'System' },
  { to: '/admin/roles', label: 'Roles & Permissions', icon: ShieldCheck, superAdminOnly: true, group: 'System' },
  { to: '/admin/audit-logs', label: 'Audit Logs', icon: Activity, permission: 'audit.view', group: 'System' },
];

export function AdminLayout({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const { user, authLoading, logout, hasAdminPermission } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F7F5] text-slate-600 text-sm">
        Loading Admin Console...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/admin" replace />;
  }

  if (user.role !== 'ADMIN' && user.role !== 'SUPER_ADMIN') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAF9] p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
          <h1 className="text-xl font-bold text-slate-900">Access Denied</h1>
          <p className="text-sm text-slate-600">
            Your account does not have administrative permissions to view this control center.
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <Link
              to="/dashboard"
              className="px-4 py-2 rounded-lg text-sm font-semibold bg-[#064E3B] text-white"
            >
              Go to Dashboard
            </Link>
            <Link
              to="/"
              className="px-4 py-2 rounded-lg text-sm font-semibold border border-slate-200 text-slate-700"
            >
              Public Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const visibleItems = ADMIN_NAV.filter((item) => {
    if (item.superAdminOnly) return user.role === 'SUPER_ADMIN';
    if (item.permission) return hasAdminPermission(item.permission);
    return true;
  });

  const groups: Array<AdminNavItem['group']> = ['Operations', 'Travel Data', 'Dynamic CMS', 'System'];

  const handleLogout = async () => {
    await logout();
    navigate('/admin');
  };

  const renderSidebarLinks = (closeOnClick = false) => (
    <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
      {groups.map((group) => {
        const items = visibleItems.filter((i) => i.group === group);
        if (items.length === 0) return null;
        return (
          <div key={group}>
            <div className="px-3 mb-1.5 text-[11px] font-semibold tracking-wide text-emerald-200/60">
              {group}
            </div>
            <div className="space-y-0.5">
              {items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => closeOnClick && setSidebarOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-emerald-700 text-white'
                          : 'text-emerald-100/80 hover:bg-emerald-900/60 hover:text-white'
                      }`
                    }
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F4F7F5] text-slate-900">
      {/* Desktop Deep-Forest Admin Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 bg-[#032B21] text-white shrink-0">
        <div className="h-16 px-5 flex items-center justify-between border-b border-emerald-900/70">
          <Link to="/admin/dashboard" className="text-lg font-extrabold tracking-tight text-white">
            GhuriGo Admin
          </Link>
        </div>

        {renderSidebarLinks(false)}

        <div className="p-4 border-t border-emerald-900/70 space-y-2">
          <div className="px-2">
            <div className="text-xs font-semibold text-white truncate">{user.fullName}</div>
            <div className="text-[11px] text-emerald-200/70 truncate">
              {user.role === 'SUPER_ADMIN' ? 'Super Admin' : 'Administrator'} · {user.email}
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-emerald-100/80 hover:bg-emerald-900/70 hover:text-white transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/50" onClick={() => setSidebarOpen(false)} />
          <aside className="relative w-64 max-w-[82vw] bg-[#032B21] text-white h-full flex flex-col z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-emerald-900/70">
              <span className="text-lg font-extrabold">GhuriGo Admin</span>
              <button type="button" onClick={() => setSidebarOpen(false)} className="p-1.5">
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderSidebarLinks(true)}
          </aside>
        </div>
      )}

      {/* Main Viewport */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Open admin menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-slate-500 truncate">
              <Link to="/admin/dashboard" className="hidden sm:inline hover:text-slate-900">
                Admin
              </Link>
              <span className="hidden sm:inline mx-2 text-slate-300">/</span>
              <span className="font-semibold text-slate-900">{title}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 border border-slate-200 hover:bg-slate-50 whitespace-nowrap"
            >
              <span className="hidden sm:inline">View Public Site</span>
              <span className="sm:hidden">Site</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
