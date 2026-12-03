import {
  Bookmark,
  CalendarCheck,
  Compass,
  LayoutDashboard,
  LogOut,
  Settings,
  Shield,
  User,
  X,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.tsx';
import { UserAvatar } from './UserAvatar.tsx';

interface UserProfileSidebarProps {
  open: boolean;
  onClose: () => void;
}

const SIDEBAR_GROUPS = [
  {
    heading: 'MAIN NAVIGATION',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, end: true },
    ],
  },
  {
    heading: 'TRAVEL MANAGEMENT',
    items: [
      { to: '/dashboard/plan-trip', label: 'Plan a Trip', icon: Compass, end: false },
      { to: '/dashboard/my-trips', label: 'My Trips', icon: Bookmark, end: false },
      { to: '/dashboard/my-bookings', label: 'My Bookings', icon: CalendarCheck, end: false },
    ],
  },
  {
    heading: 'ACCOUNT MANAGEMENT',
    items: [
      { to: '/dashboard/profile', label: 'My Profile', icon: User, end: true },
      { to: '/dashboard/settings', label: 'Settings', icon: Settings, end: true },
    ],
  },
] as const;

export function UserProfileSidebar({ open, onClose }: UserProfileSidebarProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    const focusTimer = window.setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 50);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
      window.clearTimeout(focusTimer);
    };
  }, [open, onClose]);

  if (!user) return null;

  const handleLogout = async () => {
    await logout();
    onClose();
    navigate('/');
  };

  return (
    <div
      className={`fixed inset-0 z-50 transition-opacity duration-200 ${
        open ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
      }`}
      aria-hidden={!open}
    >
      {/* Backdrop Overlay */}
      <div
        className="fixed inset-0 bg-slate-950/40 backdrop-blur-[1px]"
        onClick={onClose}
      />

      {/* Right-Side Slide-Over Drawer */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Account navigation"
        className={`fixed top-0 right-0 h-full w-full max-w-[320px] sm:w-80 bg-white border-l border-slate-200 shadow-2xl flex flex-col transform transition-transform duration-200 ease-out ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {/* User Profile Header */}
        <div className="px-5 py-4 border-b border-slate-200 bg-[#F8FAF9] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <UserAvatar
              src={user.role === 'USER' ? user.avatarUrl : null}
              name={user.fullName}
              size="md"
            />
            <div className="min-w-0">
              <div className="text-sm font-bold text-slate-900 truncate">{user.fullName}</div>
              <div className="text-xs text-slate-500 truncate">{user.email}</div>
            </div>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close account menu"
            className="p-2 rounded-lg text-slate-600 hover:bg-slate-200/60 hover:text-slate-900 min-h-[40px] min-w-[40px] flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Groups */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {SIDEBAR_GROUPS.map((group) => (
            <div key={group.heading}>
              <div className="px-3 mb-1.5 text-[11px] font-semibold tracking-wider text-slate-400">
                {group.heading}
              </div>
              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      onClick={onClose}
                      className={({ isActive }) =>
                        `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors min-h-[44px] ${
                          isActive
                            ? 'bg-[#064E3B] text-white'
                            : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                        }`
                      }
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}

          {(user.role === 'ADMIN' || user.role === 'SUPER_ADMIN') && (
            <div className="pt-3 border-t border-slate-100">
              <div className="px-3 mb-1.5 text-[11px] font-semibold tracking-wider text-slate-400">
                ADMINISTRATION
              </div>
              <Link
                to="/admin/dashboard"
                onClick={onClose}
                className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold text-[#064E3B] hover:bg-emerald-50 transition-colors min-h-[44px]"
              >
                <Shield className="w-4 h-4 shrink-0" />
                <span>Admin Panel</span>
              </Link>
            </div>
          )}
        </nav>

        {/* Bottom Logout Action */}
        <div className="p-4 border-t border-slate-200 bg-white">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold text-red-700 hover:bg-red-50 transition-colors min-h-[44px]"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Logout</span>
          </button>
        </div>
      </aside>
    </div>
  );
}
