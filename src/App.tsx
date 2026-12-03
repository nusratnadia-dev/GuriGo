/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import { SiteConfigProvider } from './client/context/SiteConfigContext';
import { AuthProvider } from './client/context/AuthContext';
import { PublicLayout } from './client/components/PublicLayout';

// Public Pages
import { HomePage } from './client/pages/public/HomePage';
import { DestinationsPage } from './client/pages/public/DestinationsPage';
import { DestinationDetailPage } from './client/pages/public/DestinationDetailPage';
import { CmsDynamicPage } from './client/pages/public/CmsDynamicPage';

// Auth Pages
import {
  ForgotPasswordPage,
  LoginPage,
  RegisterPage,
  ResetPasswordPage,
  VerifyEmailPage,
} from './client/pages/auth/AuthPages';

// User Dashboard Pages
import { DashboardOverviewPage } from './client/pages/dashboard/DashboardOverviewPage';
import { PlanTripPage } from './client/pages/dashboard/PlanTripPage';
import { MyTripsPage, TripDetailPage } from './client/pages/dashboard/MyTripsPage';
import { BookingDetailPage, MyBookingsPage } from './client/pages/dashboard/MyBookingsPage';
import { CheckoutPage } from './client/pages/dashboard/CheckoutPage';
import { ProfilePage, SettingsPage } from './client/pages/dashboard/ProfileSettingsPages';

// Admin Panel Pages
import { AdminEntryPage } from './client/pages/admin/AdminEntryPage';
import { AdminDashboardPage } from './client/pages/admin/AdminDashboardPage';
import {
  AdminBookingsPage,
  AdminTripsPage,
  AdminUserDetailPage,
  AdminUsersPage,
} from './client/pages/admin/AdminOperationsPages';
import {
  AdminDestinationsPage,
  AdminHotelsPage,
  AdminRoomTypesPage,
  AdminTransportPage,
} from './client/pages/admin/AdminTravelDataPages';
import {
  AdminCmsPageEditor,
  AdminCmsPagesList,
  AdminMediaLibraryPage,
} from './client/pages/admin/AdminCmsPages';
import {
  AdminAuditLogsPage,
  AdminFooterPage,
  AdminNavigationPage,
  AdminRolesPage,
  AdminSettingsPage,
} from './client/pages/admin/AdminSystemPages';
import { AdminEmailSettingsPage } from './client/pages/admin/AdminEmailSettingsPage';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function NotFoundPage() {
  return (
    <PublicLayout>
      <section className="mx-auto flex min-h-[68vh] max-w-2xl flex-col items-center justify-center px-6 py-24 text-center">
        <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E8F1EC] text-[#14532D]">
          <Compass className="h-7 w-7" />
        </div>
        <p className="font-mono text-xs font-medium tracking-widest text-[#14532D] uppercase">
          Error 404
        </p>
        <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-[#111827] sm:text-4xl">
          This route is off the map
        </h1>
        <p className="mt-4 max-w-md text-base text-[#4B5563]">
          The page or destination you are looking for does not exist or may have been moved.
          Return to explore Bangladesh routes and plan your trip within budget.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-lg bg-[#14532D] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0F3F22]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </Link>
          <Link
            to="/destinations"
            className="inline-flex items-center gap-2 rounded-lg border border-[#D1D5DB] bg-white px-5 py-2.5 text-sm font-semibold text-[#111827] transition hover:bg-[#F9FAFB]"
          >
            Explore Destinations
          </Link>
        </div>
      </section>
    </PublicLayout>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <SiteConfigProvider>
        <AuthProvider>
          <ScrollToTop />
          <Routes>
            {/* Public Website Routes */}
            <Route path="/" element={<HomePage />} />
            <Route path="/destinations" element={<DestinationsPage />} />
            <Route path="/destinations/:slug" element={<DestinationDetailPage />} />
            <Route path="/about" element={<CmsDynamicPage forcedSlug="about" />} />
            <Route path="/contact" element={<CmsDynamicPage forcedSlug="contact" />} />
            <Route path="/pages/:slug" element={<CmsDynamicPage />} />

            {/* Authentication Routes */}
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/signup" element={<Navigate to="/register" replace />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />

            {/* Convenience Aliases (reuse existing pages without duplicating components) */}
            <Route path="/plan-trip" element={<Navigate to="/dashboard/plan-trip" replace />} />
            <Route path="/my-trips" element={<Navigate to="/dashboard/my-trips" replace />} />
            <Route path="/my-bookings" element={<Navigate to="/dashboard/my-bookings" replace />} />
            <Route path="/profile" element={<Navigate to="/dashboard/profile" replace />} />
            <Route path="/settings" element={<Navigate to="/dashboard/settings" replace />} />

            {/* Authenticated User Dashboard Routes */}
            <Route path="/dashboard" element={<DashboardOverviewPage />} />
            <Route path="/dashboard/plan-trip" element={<PlanTripPage />} />
            <Route path="/dashboard/my-trips" element={<MyTripsPage />} />
            <Route path="/dashboard/my-trips/:id" element={<TripDetailPage />} />
            <Route path="/dashboard/my-bookings" element={<MyBookingsPage />} />
            <Route path="/dashboard/my-bookings/:id" element={<BookingDetailPage />} />
            <Route path="/dashboard/checkout/:bookingId" element={<CheckoutPage />} />
            <Route path="/dashboard/profile" element={<ProfilePage />} />
            <Route path="/dashboard/settings" element={<SettingsPage />} />

            {/* Admin Panel Routes */}
            <Route path="/admin" element={<AdminEntryPage />} />
            <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
            <Route path="/admin/users" element={<AdminUsersPage />} />
            <Route path="/admin/users/:id" element={<AdminUserDetailPage />} />
            <Route path="/admin/trips" element={<AdminTripsPage />} />
            <Route path="/admin/trips/:id" element={<AdminTripsPage />} />
            <Route path="/admin/bookings" element={<AdminBookingsPage />} />
            <Route path="/admin/bookings/:id" element={<AdminBookingsPage />} />
            <Route path="/admin/destinations" element={<AdminDestinationsPage />} />
            <Route path="/admin/transport" element={<AdminTransportPage />} />
            <Route path="/admin/hotels" element={<AdminHotelsPage />} />
            <Route path="/admin/room-types" element={<AdminRoomTypesPage />} />
            <Route path="/admin/cms" element={<Navigate to="/admin/cms/pages" replace />} />
            <Route path="/admin/cms/pages" element={<AdminCmsPagesList />} />
            <Route path="/admin/cms/pages/:id" element={<AdminCmsPageEditor />} />
            <Route path="/admin/cms/media" element={<AdminMediaLibraryPage />} />
            <Route path="/admin/navigation" element={<AdminNavigationPage />} />
            <Route path="/admin/footer" element={<AdminFooterPage />} />
            <Route path="/admin/settings" element={<AdminSettingsPage />} />
            <Route path="/admin/email-settings" element={<AdminEmailSettingsPage />} />
            <Route path="/admin/roles" element={<AdminRolesPage />} />
            <Route path="/admin/audit-logs" element={<AdminAuditLogsPage />} />

            {/* 404 Catch-All */}
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </AuthProvider>
      </SiteConfigProvider>
    </BrowserRouter>
  );
}
