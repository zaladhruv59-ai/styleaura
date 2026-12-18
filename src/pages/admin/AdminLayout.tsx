import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  FolderTree,
  Image,
  Layers,
  LayoutDashboard,
  Lock,
  Package,
  Scale,
  Settings,
  ShieldCheck,
  Users,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';

const ADMIN_NAV = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, exact: true },
  { to: '/admin/products', label: 'Products', icon: Package },
  { to: '/admin/audit', label: 'Link & Maintenance', icon: Wrench },
  { to: '/admin/categories', label: 'Categories', icon: FolderTree },
  { to: '/admin/collections', label: 'Collections', icon: Layers },
  { to: '/admin/banners', label: 'Banners', icon: Image },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/admin/legal', label: 'Legal & Compliance', icon: Scale },
  { to: '/admin/security', label: 'Security & Backups', icon: ShieldCheck },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
  { to: '/admin/activity', label: 'Activity Logs', icon: Activity },
];

export function AdminLayout({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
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

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 text-[#111111]">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <aside className="lg:col-span-3 rounded-xl bg-white border border-black/10 p-4 lg:sticky lg:top-20">
          <div className="px-3 pb-3 mb-3 border-b border-black/10">
            <p className="text-xs font-semibold text-[#FF5532]">Admin Console</p>
            <p className="text-xs text-[#5C5852] truncate mt-0.5">{user.email}</p>
          </div>
          <nav aria-label="Admin Navigation" className="space-y-1">
            {ADMIN_NAV.map((item) => {
              const active = item.exact
                ? pathname === item.to
                : pathname === item.to || pathname.startsWith(`${item.to}/`);
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    active
                      ? 'bg-[#111111] text-white'
                      : 'text-[#5C5852] hover:bg-[#F3F0EA] hover:text-[#111111]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </aside>

        <main className="lg:col-span-9 min-w-0">{children}</main>
      </div>
    </div>
  );
}
