import {
  Bookmark,
  CalendarCheck,
  Compass,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Shield,
  User,
  X,
} from 'lucide-react';
import React, { useState } from 'react';
import { Link, NavLink, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.tsx';
import { UserAvatar } from './UserAvatar.tsx';

const navLinks = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/dashboard/plan-trip', label: 'Plan a Trip', icon: Compass, end: false },
  { to: '/dashboard/my-trips', label: 'My Trips', icon: Bookmark, end: false },
  { to: '/dashboard/my-bookings', label: 'My Bookings', icon: CalendarCheck, end: false },
  { to: '/dashboard/profile', label: 'Profile', icon: User, end: true },
  { to: '/dashboard/settings', label: 'Settings', icon: Settings, end: true },
];

export function DashboardLayout({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const { user, authLoading, emailVerificationRequired, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAF9] text-slate-600 text-sm">
        Restoring your session...
      </div>
    );
  }

  if (!user) {
    return <Navigate to={`/login?redirect=${encodeURIComponent(location.pathname)}`} replace />;
  }

  if (emailVerificationRequired && !user.emailVerified) {
    return <Navigate to="/verify-email" replace />;
  }

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <div className="min-h-screen flex bg-[#F8FAF9] text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 bg-white border-r border-slate-200 shrink-0">
        <div className="h-16 px-6 flex items-center justify-between border-b border-slate-200">
          <Link to="/" className="text-lg font-extrabold tracking-tight text-[#064E3B]">
            GhuriGo
          </Link>
          <span className="text-xs text-slate-500">Traveler</span>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1">
          {navLinks.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#064E3B] text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="whitespace-nowrap">{item.label}</span>
              </NavLink>
            );
          })}

          {(user.role === 'ADMIN' || user.role === 'SUPER_ADMIN') && (
            <div className="pt-4 mt-4 border-t border-slate-200">
              <Link
                to="/admin/dashboard"
                className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-[#064E3B] hover:bg-emerald-50 transition-colors"
              >
                <Shield className="w-4 h-4 shrink-0" />
                <span>Admin Panel</span>
              </Link>
            </div>
          )}
        </nav>

        <div className="p-4 border-t border-slate-200">
          <div className="mb-3 px-2 flex items-center gap-3">
            {user.role === 'USER' && (
              <UserAvatar src={user.avatarUrl} name={user.fullName} size="md" />
            )}
            <div className="min-w-0">
              <div className="text-sm font-semibold text-slate-900 truncate">{user.fullName}</div>
              <div className="text-xs text-slate-500 truncate">{user.email}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-red-700 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/40"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-white h-full flex flex-col z-10 shadow-xl">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200">
              <Link to="/" className="text-lg font-extrabold text-[#064E3B]">
                GhuriGo
              </Link>
              <button type="button" onClick={() => setSidebarOpen(false)} className="p-1.5">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {navLinks.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setSidebarOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                        isActive ? 'bg-[#064E3B] text-white' : 'text-slate-600 hover:bg-slate-100'
                      }`
                    }
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200 space-y-3">
              <div className="px-2 flex items-center gap-3">
                {user.role === 'USER' && (
                  <UserAvatar src={user.avatarUrl} name={user.fullName} size="md" />
                )}
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 truncate">{user.fullName}</div>
                  <div className="text-xs text-slate-500 truncate">{user.email}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-red-700 hover:bg-red-50"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-slate-500 truncate">
              <Link to="/dashboard" className="hidden sm:inline hover:text-slate-900">
                Dashboard
              </Link>
              <span className="hidden sm:inline mx-2 text-slate-300">/</span>
              <span className="font-semibold text-slate-900">{title}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <Link
              to="/destinations"
              className="hidden sm:inline-block text-sm font-medium text-slate-600 hover:text-[#064E3B] whitespace-nowrap"
            >
              Explore Destinations
            </Link>
            <Link
              to="/dashboard/plan-trip"
              className="px-2.5 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold text-white bg-[#064E3B] hover:bg-[#065F46] transition-colors whitespace-nowrap"
            >
              Plan Trip
            </Link>
            {user.role === 'USER' && (
              <Link to="/dashboard/profile" aria-label="Open profile" className="shrink-0">
                <UserAvatar src={user.avatarUrl} name={user.fullName} size="sm" />
              </Link>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-6xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
