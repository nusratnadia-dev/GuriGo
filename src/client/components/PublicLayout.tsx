import { ChevronDown, Menu, X } from 'lucide-react';
import React, { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.tsx';
import { useSiteConfig } from '../context/SiteConfigContext.tsx';
import { sanitizeHref } from '../lib/api.ts';
import { UserAvatar } from './UserAvatar.tsx';
import { UserProfileSidebar } from './UserProfileSidebar.tsx';

export function PublicLayout({ children }: { children: React.ReactNode }) {
  const { user, authLoading } = useAuth();
  const { settings, footer, navigation } = useSiteConfig();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileSidebarOpen, setProfileSidebarOpen] = useState(false);

  const siteName = settings?.siteName || 'GhuriGo';
  const topNav =
    navigation.length > 0
      ? navigation.slice(0, 5)
      : [
          { id: 1, label: 'Home', url: '/', parentId: null, sortOrder: 1, isEnabled: true },
          { id: 2, label: 'Destinations', url: '/destinations', parentId: null, sortOrder: 2, isEnabled: true },
          { id: 3, label: 'Plan Trip', url: '/dashboard/plan-trip', parentId: null, sortOrder: 3, isEnabled: true },
          { id: 4, label: 'About', url: '/about', parentId: null, sortOrder: 4, isEnabled: true },
          { id: 5, label: 'Contact', url: '/contact', parentId: null, sortOrder: 5, isEnabled: true },
        ];

  const primaryActionPath = user
    ? user.role === 'SUPER_ADMIN' || user.role === 'ADMIN'
      ? '/admin/dashboard'
      : '/dashboard'
    : '/login';
  const primaryActionLabel = user
    ? user.role === 'SUPER_ADMIN' || user.role === 'ADMIN'
      ? 'Admin Panel'
      : 'Dashboard'
    : 'Sign In';

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAF9] text-slate-900">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <Link
            to="/"
            className="text-xl font-extrabold tracking-tight text-[#064E3B] whitespace-nowrap shrink-0"
          >
            {siteName}
          </Link>

          {/* Zone 2: 4–5 Clean Typography Nav Links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            {topNav.map((item) => (
              <NavLink
                key={item.id}
                to={sanitizeHref(item.url)}
                end={item.url === '/'}
                className={({ isActive }) =>
                  `whitespace-nowrap shrink-0 transition-colors pb-0.5 ${
                    isActive
                      ? 'text-[#064E3B] font-semibold border-b-2 border-[#064E3B]'
                      : 'hover:text-[#064E3B]'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          {/* Zone 3: Auth-Aware Account Trigger or Sign In / Sign Up */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {authLoading ? (
              <div className="h-9 w-20 rounded-lg bg-slate-100 animate-pulse" aria-hidden="true" />
            ) : user ? (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  setProfileSidebarOpen(true);
                }}
                aria-label="Open profile menu"
                aria-expanded={profileSidebarOpen}
                className="inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1.5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 transition-colors min-h-[40px]"
              >
                <UserAvatar
                  src={user.role === 'USER' ? user.avatarUrl : null}
                  name={user.fullName}
                  size="sm"
                />
                <span className="hidden sm:inline text-sm font-semibold text-slate-800 max-w-[140px] truncate">
                  {user.fullName}
                </span>
                <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
              </button>
            ) : (
              <div className="hidden sm:flex items-center gap-2.5">
                <Link
                  to="/login"
                  className="inline-flex items-center justify-center px-3.5 py-2 rounded-lg text-sm font-semibold text-slate-700 hover:text-[#064E3B] hover:bg-slate-100 transition-colors whitespace-nowrap"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center justify-center px-4 py-2 rounded-lg text-sm font-semibold text-white bg-[#064E3B] hover:bg-[#065F46] transition-colors whitespace-nowrap shrink-0"
                >
                  Sign Up
                </Link>
              </div>
            )}
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              className="md:hidden p-2 rounded-lg text-slate-700 hover:bg-slate-100 min-h-[40px] min-w-[40px] flex items-center justify-center"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-2">
            {topNav.map((item) => (
              <Link
                key={item.id}
                to={sanitizeHref(item.url)}
                onClick={() => setMobileOpen(false)}
                className="block py-2 text-sm font-medium text-slate-700 hover:text-[#064E3B]"
              >
                {item.label}
              </Link>
            ))}
            <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-3">
              {user ? (
                <>
                  <Link
                    to={primaryActionPath}
                    onClick={() => setMobileOpen(false)}
                    className="flex-1 text-center px-4 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#064E3B]"
                  >
                    {primaryActionLabel}
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      setProfileSidebarOpen(true);
                    }}
                    className="flex-1 text-center px-4 py-2.5 rounded-lg text-sm font-semibold text-[#064E3B] border border-slate-200"
                  >
                    Account Menu
                  </button>
                </>
              ) : (
                <>
                  <Link
                    to="/login"
                    onClick={() => setMobileOpen(false)}
                    className="flex-1 text-center px-4 py-2.5 rounded-lg text-sm font-semibold text-[#064E3B] border border-slate-200"
                  >
                    Login
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => setMobileOpen(false)}
                    className="flex-1 text-center px-4 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#064E3B]"
                  >
                    Sign Up
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <UserProfileSidebar
        open={profileSidebarOpen}
        onClose={() => setProfileSidebarOpen(false)}
      />

      <main className="flex-1">{children}</main>

      {/* Dynamic CMS-Driven Quiet Footer */}
      {(!footer || footer.isVisible) && (
        <footer className="bg-[#032B21] text-slate-200 border-t border-emerald-950">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 md:grid-cols-12 gap-10">
            <div className="md:col-span-5 space-y-3">
              <div className="text-xl font-bold text-white tracking-tight">{siteName}</div>
              <p className="text-sm text-emerald-100/80 leading-relaxed max-w-md">
                {footer?.description ||
                  'GhuriGo is a Bangladesh domestic travel planning and BDT budget estimation platform. All transport fares, hotel rates, and bookings are sample estimates.'}
              </p>
            </div>

            <div className="md:col-span-3 space-y-3">
              <h3 className="text-sm font-semibold text-white">Explore</h3>
              <ul className="space-y-2 text-sm text-emerald-100/80">
                {(footer?.links || []).map((link, idx) => (
                  <li key={`${link.url}-${idx}`}>
                    <Link to={sanitizeHref(link.url)} className="hover:text-white transition-colors">
                      {link.label}
                    </Link>
                  </li>
                ))}
                <li>
                  <Link to="/admin" className="hover:text-white transition-colors">
                    Admin Console
                  </Link>
                </li>
              </ul>
            </div>

            <div className="md:col-span-4 space-y-3">
              <h3 className="text-sm font-semibold text-white">Contact</h3>
              <div className="space-y-1.5 text-sm text-emerald-100/80 break-words">
                <p>{footer?.contactAddress || 'Dhanmondi, Dhaka, Bangladesh'}</p>
                <p>{footer?.contactEmail || settings?.contactEmail || 'hello@ghurigo.com.bd'}</p>
                <p className="tabular-nums">{footer?.contactPhone || settings?.contactPhone || '+880 1700-000000'}</p>
              </div>
              {footer?.social && footer.social.length > 0 && (
                <div className="flex flex-wrap gap-4 pt-2 text-xs text-emerald-200/80">
                  {footer.social.map((s, idx) => (
                    <a
                      key={idx}
                      href={sanitizeHref(s.url)}
                      target="_blank"
                      rel="noreferrer"
                      className="hover:text-white transition-colors"
                    >
                      {s.label}
                    </a>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="border-t border-emerald-900/70">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-emerald-200/70">
              <span>
                {footer?.copyrightText ||
                  '© 2026 GhuriGo. Explore Bangladesh, Plan Smart, Travel Within Your Budget.'}
              </span>
              <span>Bangladesh Domestic Travel Planning · Sample Estimates Only</span>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
