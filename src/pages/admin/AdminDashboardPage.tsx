import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Database, Plus } from 'lucide-react';
import { useStore } from '../../contexts/StoreContext';
import {
  fetchAdminProducts,
  fetchAllProfiles,
  fetchAnalyticsData,
  fetchCategories,
  seedInitialCatalogIfEmpty,
} from '../../services/firestoreService';
import type { AdminActivityLog, Product } from '../../types';
import { AdminLayout } from './AdminLayout';

export function AdminDashboardPage() {
  const { refreshCatalog } = useStore();
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [seedMessage, setSeedMessage] = useState('');
  const [stats, setStats] = useState({
    totalProducts: 0,
    publishedProducts: 0,
    draftProducts: 0,
    totalCategories: 0,
    totalUsers: 0,
    productClicks: 0,
    affiliateClicks: 0,
  });
  const [topProducts, setTopProducts] = useState<Product[]>([]);
  const [recentLogs, setRecentLogs] = useState<AdminActivityLog[]>([]);

  const loadOverview = async () => {
    setLoading(true);
    try {
      const [prods, cats, profiles, analytics] = await Promise.all([
        fetchAdminProducts(),
        fetchCategories(true),
        fetchAllProfiles().catch(() => []),
        fetchAnalyticsData().catch(() => ({
          productClicks: [],
          affiliateClicks: [],
          activityLogs: [],
        })),
      ]);

      const published = prods.filter((p) => p.status === 'published').length;
      const drafts = prods.filter((p) => p.status === 'draft').length;

      setStats({
        totalProducts: prods.length,
        publishedProducts: published,
        draftProducts: drafts,
        totalCategories: cats.length,
        totalUsers: profiles.length,
        productClicks: analytics.productClicks.length,
        affiliateClicks: analytics.affiliateClicks.length,
      });

      const sorted = [...prods].sort(
        (a, b) =>
          (b.affiliateClickCount ?? 0) +
          (b.clickCount ?? 0) -
          ((a.affiliateClickCount ?? 0) + (a.clickCount ?? 0)),
      );
      setTopProducts(sorted.slice(0, 5));
      setRecentLogs(analytics.activityLogs.slice(0, 6));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOverview();
  }, []);

  const handleSeed = async () => {
    setSeeding(true);
    setSeedMessage('');
    try {
      const created = await seedInitialCatalogIfEmpty();
      setSeedMessage(
        created
          ? 'Starter catalog seeded into Firestore.'
          : 'Database already contains products and categories.',
      );
      await Promise.all([loadOverview(), refreshCatalog()]);
    } catch (err) {
      setSeedMessage(err instanceof Error ? err.message : 'Seed failed.');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#111111]">
              Dashboard Overview
            </h1>
            <p className="text-sm text-[#5C5852] mt-1">
              Live database inventory, affiliate clicks, and recent administrative activity.
            </p>
          </div>
          <div className="flex items-center gap-3">
            {stats.totalProducts === 0 && !loading && (
              <button
                type="button"
                disabled={seeding}
                onClick={() => void handleSeed()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#111111] hover:bg-[#2B2926] text-xs font-semibold text-white"
              >
                <Database className="w-4 h-4" />
                <span>{seeding ? 'Seeding...' : 'Seed Starter Catalog'}</span>
              </button>
            )}
            <Link
              to="/admin/products/new"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#FF5532] hover:bg-[#E24322] text-xs font-semibold text-white whitespace-nowrap transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Add Product</span>
            </Link>
          </div>
        </div>

        {seedMessage && (
          <div className="p-3.5 rounded-lg bg-[#F3F0EA] border border-black/10 text-xs text-[#111111]">
            {seedMessage}
          </div>
        )}

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: 'Total Products', value: stats.totalProducts },
            { label: 'Published', value: stats.publishedProducts },
            { label: 'Drafts', value: stats.draftProducts },
            { label: 'Categories', value: stats.totalCategories },
            { label: 'Registered Users', value: stats.totalUsers },
            { label: 'Product Clicks', value: stats.productClicks },
            { label: 'Affiliate Outbound', value: stats.affiliateClicks },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="rounded-xl bg-white border border-black/10 p-5"
            >
              <p className="text-xs text-[#5C5852] mb-2">{kpi.label}</p>
              <p className="text-2xl font-mono font-semibold text-[#111111] tabular-nums">
                {loading ? '—' : kpi.value}
              </p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl bg-white border border-black/10 p-6">
            <h2 className="font-display text-lg font-semibold text-[#111111] mb-4">
              Catalog Spotlight
            </h2>
            {topProducts.length === 0 ? (
              <p className="text-sm text-[#5C5852]">
                No products saved in Firestore yet. Add a product or seed the starter catalog.
              </p>
            ) : (
              <div className="divide-y divide-black/10">
                {topProducts.map((p) => (
                  <div key={p.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        to={`/admin/products/${p.id}/edit`}
                        className="text-sm font-medium text-[#111111] hover:text-[#FF5532] truncate block"
                      >
                        {p.name}
                      </Link>
                      <p className="text-xs text-[#5C5852]">
                        {p.platform} · {p.status}
                      </p>
                    </div>
                    <span className="text-xs font-mono text-[#111111] tabular-nums shrink-0">
                      ₹{p.currentPrice}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl bg-white border border-black/10 p-6">
            <h2 className="font-display text-lg font-semibold text-[#111111] mb-4">
              Recent Admin Activity
            </h2>
            {recentLogs.length === 0 ? (
              <p className="text-sm text-[#5C5852]">No recorded admin actions yet.</p>
            ) : (
              <div className="divide-y divide-black/10">
                {recentLogs.map((log) => (
                  <div key={log.id} className="py-3">
                    <p className="text-sm text-[#111111]">{log.summary}</p>
                    <p className="text-xs text-[#78746E] mt-0.5">
                      {log.action} · {log.actorEmail}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
