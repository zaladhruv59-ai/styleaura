/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { EditorialPreloader } from './components/editorial/EditorialPreloader';
import { CartDrawer } from './components/CartDrawer';
import { Footer } from './components/Footer';
import { Navbar } from './components/Navbar';
import { CookieConsentBanner } from './components/compliance/CookieConsentBanner';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { CookieConsentProvider } from './contexts/CookieConsentContext';
import { StoreProvider } from './contexts/StoreContext';
import { LoginPage, ProfilePage, RegisterPage } from './pages/AuthPages';
import { CategoriesPage } from './pages/CategoriesPage';
import { CategoryDetailPage } from './pages/CategoryDetailPage';
import { CollectionDetailPage, CollectionsPage } from './pages/CollectionsPage';
import { ComparePage } from './pages/ComparePage';
import { ExplorePage } from './pages/ExplorePage';
import { HomePage } from './pages/HomePage';
import { AboutPage } from './pages/InfoPages';
import {
  ContactAndGrievancePage,
  CopyrightIpReportPage,
  DynamicLegalPage,
  LegalCentreHubPage,
} from './pages/LegalCentrePages';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { ProductsPage } from './pages/ProductsPage';
import { StyleFinderPage } from './pages/StyleFinderPage';
import { WishlistPage } from './pages/WishlistPage';
import { AdminActivityPage } from './pages/admin/AdminActivityPage';
import { AdminAnalyticsPage } from './pages/admin/AdminAnalyticsPage';
import { AdminAuditPage } from './pages/admin/AdminAuditPage';
import { AdminBannersPage } from './pages/admin/AdminBannersPage';
import { AdminCategoriesPage } from './pages/admin/AdminCategoriesPage';
import { AdminCollectionsPage } from './pages/admin/AdminCollectionsPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminLegalPage } from './pages/admin/AdminLegalPage';
import { AdminProductFormPage } from './pages/admin/AdminProductFormPage';
import { AdminProductsPage } from './pages/admin/AdminProductsPage';
import { AdminSecurityPage } from './pages/admin/AdminSecurityPage';
import { AdminSettingsPage } from './pages/admin/AdminSettingsPage';
import { AdminUsersPage } from './pages/admin/AdminUsersPage';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function AdminRouteGuard({ children }: { children: React.ReactNode }) {
  const { authReady, user, isAdmin } = useAuth();

  if (!authReady) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
        <div className="h-64 rounded-xl bg-[#F3F0EA] border border-black/10 animate-pulse" />
      </div>
    );
  }

  if (!user || !isAdmin) {
    return (
      <div className="max-w-lg mx-auto px-4 py-20 text-center">
        <div className="rounded-xl bg-white border border-black/10 p-10">
          <Lock className="w-8 h-8 text-[#FF5532] mx-auto mb-3" />
          <h1 className="font-display text-2xl font-semibold text-[#111111] mb-2">
            Administrator Access Required
          </h1>
          <p className="text-sm text-[#5C5852] mb-6 leading-relaxed">
            {user
              ? `Signed in as ${user.email}, which does not hold administrator privileges in the database.`
              : 'Sign in with your authorized administrator account to manage products, images, categories, and analytics.'}
          </p>
          <div className="flex items-center justify-center gap-3">
            {!user && (
              <Link
                to="/login"
                className="px-5 py-2.5 rounded-lg bg-[#FF5532] hover:bg-[#E24322] text-xs font-semibold text-white transition-colors"
              >
                Sign In as Admin
              </Link>
            )}
            <Link
              to="/"
              className="px-5 py-2.5 rounded-lg bg-[#F3F0EA] border border-black/10 text-xs font-medium text-[#111111]"
            >
              Return to Storefront
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

function NotFoundPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 py-24 text-center">
      <h1 className="font-display text-3xl font-semibold text-[#111111] mb-3">
        Page Not Found
      </h1>
      <p className="text-sm text-[#5C5852] mb-6">
        The editorial destination you requested does not exist.
      </p>
      <Link
        to="/"
        className="inline-flex items-center px-5 py-2.5 rounded-lg bg-[#111111] hover:bg-[#FF5532] text-xs font-semibold text-white transition-colors"
      >
        Return Home
      </Link>
    </div>
  );
}

export default function App() {
  const [introComplete, setIntroComplete] = useState(false);

  return (
    <ErrorBoundary>
      <AuthProvider>
        <CookieConsentProvider>
          <StoreProvider>
            <BrowserRouter>
              <ScrollToTop />
              {!introComplete && (
                <EditorialPreloader onComplete={() => setIntroComplete(true)} />
              )}
              <div className="min-h-screen flex flex-col bg-[#FAF8F5] text-[#111111]">
                <Navbar />
                <CartDrawer />
                <main className="flex-1">
                  <Routes>
                    {/* Public Discovery Routes */}
                    <Route path="/" element={<HomePage />} />
                    <Route path="/explore" element={<ExplorePage />} />
                    <Route path="/categories" element={<CategoriesPage />} />
                    <Route path="/categories/:slug" element={<CategoryDetailPage />} />
                    <Route path="/products" element={<ProductsPage />} />
                    <Route path="/products/:slug" element={<ProductDetailPage />} />
                    <Route path="/collections" element={<CollectionsPage />} />
                    <Route path="/collections/:slug" element={<CollectionDetailPage />} />
                    <Route path="/wishlist" element={<WishlistPage />} />
                    <Route path="/compare" element={<ComparePage />} />
                    <Route path="/style-finder" element={<StyleFinderPage />} />
                    <Route path="/search" element={<ProductsPage initialSearchFocus />} />

                    {/* Account & Legal Centre Routes */}
                    <Route path="/login" element={<LoginPage />} />
                    <Route path="/register" element={<RegisterPage />} />
                    <Route path="/profile" element={<ProfilePage />} />
                    <Route path="/about" element={<AboutPage />} />
                    <Route path="/legal" element={<LegalCentreHubPage />} />
                    <Route path="/legal/:slug" element={<DynamicLegalPage />} />
                    <Route
                      path="/privacy-policy"
                      element={<DynamicLegalPage forcedSlug="privacy-policy" />}
                    />
                    <Route
                      path="/terms"
                      element={<DynamicLegalPage forcedSlug="terms-and-conditions" />}
                    />
                    <Route
                      path="/affiliate-disclosure"
                      element={<DynamicLegalPage forcedSlug="affiliate-disclosure" />}
                    />
                    <Route
                      path="/disclaimer"
                      element={<DynamicLegalPage forcedSlug="disclaimer" />}
                    />
                    <Route
                      path="/cookie-policy"
                      element={<DynamicLegalPage forcedSlug="cookie-policy" />}
                    />
                    <Route path="/contact" element={<ContactAndGrievancePage mode="contact" />} />
                    <Route
                      path="/grievance-policy"
                      element={<ContactAndGrievancePage mode="grievance" />}
                    />
                    <Route path="/copyright-policy" element={<CopyrightIpReportPage />} />
                    <Route
                      path="/purchases-shipping-returns"
                      element={<DynamicLegalPage forcedSlug="purchases-shipping-returns" />}
                    />

                  {/* Protected Admin Panel Routes */}
                  <Route
                    path="/admin"
                    element={
                      <AdminRouteGuard>
                        <AdminDashboardPage />
                      </AdminRouteGuard>
                    }
                  />
                  <Route
                    path="/admin/products"
                    element={
                      <AdminRouteGuard>
                        <AdminProductsPage />
                      </AdminRouteGuard>
                    }
                  />
                  <Route
                    path="/admin/products/new"
                    element={
                      <AdminRouteGuard>
                        <AdminProductFormPage />
                      </AdminRouteGuard>
                    }
                  />
                  <Route
                    path="/admin/products/:id/edit"
                    element={
                      <AdminRouteGuard>
                        <AdminProductFormPage />
                      </AdminRouteGuard>
                    }
                  />
                  <Route
                    path="/admin/categories"
                    element={
                      <AdminRouteGuard>
                        <AdminCategoriesPage />
                      </AdminRouteGuard>
                    }
                  />
                  <Route
                    path="/admin/collections"
                    element={
                      <AdminRouteGuard>
                        <AdminCollectionsPage />
                      </AdminRouteGuard>
                    }
                  />
                  <Route
                    path="/admin/banners"
                    element={
                      <AdminRouteGuard>
                        <AdminBannersPage />
                      </AdminRouteGuard>
                    }
                  />
                  <Route
                    path="/admin/users"
                    element={
                      <AdminRouteGuard>
                        <AdminUsersPage />
                      </AdminRouteGuard>
                    }
                  />
                  <Route
                    path="/admin/analytics"
                    element={
                      <AdminRouteGuard>
                        <AdminAnalyticsPage />
                      </AdminRouteGuard>
                    }
                  />
                  <Route
                    path="/admin/settings"
                    element={
                      <AdminRouteGuard>
                        <AdminSettingsPage />
                      </AdminRouteGuard>
                    }
                  />
                  <Route
                    path="/admin/legal"
                    element={
                      <AdminRouteGuard>
                        <AdminLegalPage />
                      </AdminRouteGuard>
                    }
                  />
                  <Route
                    path="/admin/audit"
                    element={
                      <AdminRouteGuard>
                        <AdminAuditPage />
                      </AdminRouteGuard>
                    }
                  />
                  <Route
                    path="/admin/security"
                    element={
                      <AdminRouteGuard>
                        <AdminSecurityPage />
                      </AdminRouteGuard>
                    }
                  />
                  <Route
                    path="/admin/activity"
                    element={
                      <AdminRouteGuard>
                        <AdminActivityPage />
                      </AdminRouteGuard>
                    }
                  />

                  <Route path="*" element={<NotFoundPage />} />
                </Routes>
              </main>
              <Footer />
              <CookieConsentBanner />
            </div>
          </BrowserRouter>
        </StoreProvider>
        </CookieConsentProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
