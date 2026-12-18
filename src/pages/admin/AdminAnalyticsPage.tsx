import { useEffect, useMemo, useState } from 'react';
import {
  fetchAdminProducts,
  fetchAffiliatePartners,
  fetchClickAnalyticsData,
} from '../../services/firestoreService';
import type {
  AffiliateClickEvent,
  AffiliatePartnerConfig,
  AnalyticsCommissionConfig,
  Product,
  ProductClickEvent,
} from '../../types';
import {
  buildAnalyticsSummary,
  DEFAULT_COMMISSION_CONFIG,
} from '../../utils/analytics';
import { formatINR } from '../../utils/catalog';
import { AdminLayout } from './AdminLayout';

const COMMISSION_CONFIG_KEY = 'styleaura_commission_config_v1';

function loadSavedCommissionConfig(): AnalyticsCommissionConfig {
  try {
    const raw = localStorage.getItem(COMMISSION_CONFIG_KEY);
    if (!raw) return DEFAULT_COMMISSION_CONFIG;
    const parsed = JSON.parse(raw) as Partial<AnalyticsCommissionConfig>;
    return {
      conversionRatePercent:
        typeof parsed.conversionRatePercent === 'number'
          ? parsed.conversionRatePercent
          : DEFAULT_COMMISSION_CONFIG.conversionRatePercent,
      platformRatesPercent: {
        Amazon:
          parsed.platformRatesPercent?.Amazon ??
          DEFAULT_COMMISSION_CONFIG.platformRatesPercent.Amazon,
        Flipkart:
          parsed.platformRatesPercent?.Flipkart ??
          DEFAULT_COMMISSION_CONFIG.platformRatesPercent.Flipkart,
        Meesho:
          parsed.platformRatesPercent?.Meesho ??
          DEFAULT_COMMISSION_CONFIG.platformRatesPercent.Meesho,
      },
    };
  } catch {
    return DEFAULT_COMMISSION_CONFIG;
  }
}

export function AdminAnalyticsPage() {
  const [loading, setLoading] = useState(true);
  const [productClicks, setProductClicks] = useState<ProductClickEvent[]>([]);
  const [affiliateClicks, setAffiliateClicks] = useState<AffiliateClickEvent[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [partners, setPartners] = useState<AffiliatePartnerConfig[]>([]);
  const [config, setConfig] = useState<AnalyticsCommissionConfig>(() =>
    loadSavedCommissionConfig(),
  );

  useEffect(() => {
    void (async () => {
      setLoading(true);
      try {
        const [analytics, prods, partnerList] = await Promise.all([
          fetchClickAnalyticsData(250),
          fetchAdminProducts(),
          fetchAffiliatePartners(),
        ]);
        setProductClicks(analytics.productClicks);
        setAffiliateClicks(analytics.affiliateClicks);
        setProducts(prods);
        setPartners(partnerList);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const updateConfig = (next: AnalyticsCommissionConfig) => {
    setConfig(next);
    try {
      localStorage.setItem(COMMISSION_CONFIG_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage error
    }
  };

  const summary = useMemo(
    () =>
      buildAnalyticsSummary(
        products,
        productClicks,
        affiliateClicks,
        partners,
        config,
      ),
    [products, productClicks, affiliateClicks, partners, config],
  );

  const maxDailyCount = Math.max(
    1,
    ...summary.dailyTrend.map((d) => Math.max(d.views, d.outbound)),
  );

  const categoryMap = new Map<string, number>();
  for (const clk of productClicks) {
    const key = clk.categorySlug || 'uncategorized';
    categoryMap.set(key, (categoryMap.get(key) ?? 0) + 1);
  }
  const categoryBreakdown = Array.from(categoryMap.entries()).sort(
    (a, b) => b[1] - a[1],
  );

  return (
    <AdminLayout>
      <div className="space-y-8">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#111111]">
            Affiliate &amp; Catalog Analytics
          </h1>
          <p className="text-sm text-[#5C5852] mt-1">
            Real recorded storefront clicks, per-retailer conversion ratios, and projected commission modeling across approved partner networks.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl bg-white border border-black/10 p-5">
            <p className="text-xs text-[#5C5852] mb-2">Total Product Views</p>
            <p className="text-3xl font-mono font-semibold text-[#111111] tabular-nums">
              {loading ? '—' : summary.totalViews}
            </p>
          </div>
          <div className="rounded-xl bg-white border border-black/10 p-5">
            <p className="text-xs text-[#5C5852] mb-2">Outbound Affiliate Clicks</p>
            <p className="text-3xl font-mono font-semibold text-[#FF5532] tabular-nums">
              {loading ? '—' : summary.totalOutbound}
            </p>
          </div>
          <div className="rounded-xl bg-white border border-black/10 p-5">
            <p className="text-xs text-[#5C5852] mb-2">Tracked CTR</p>
            <p className="text-3xl font-mono font-semibold text-emerald-700 tabular-nums">
              {loading ? '—' : `${summary.overallCtrPercent}%`}
            </p>
          </div>
          <div className="rounded-xl bg-white border border-black/10 p-5">
            <p className="text-xs text-[#5C5852] mb-2">
              Estimated Commission (Projected)
            </p>
            <p className="text-3xl font-mono font-semibold text-[#111111] tabular-nums">
              {loading ? '—' : formatINR(summary.totalEstimatedCommission)}
            </p>
            <p className="text-[11px] text-[#78746E] mt-1">
              Based on {config.conversionRatePercent}% conv. on approved partners
            </p>
          </div>
        </div>

        {/* Interactive Commission Rate & Conversion Modeler */}
        <div className="rounded-xl bg-white border border-black/10 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#111111]">
                Commission &amp; Conversion Modeler
              </h2>
              <p className="text-xs text-[#5C5852]">
                Adjust assumptions to model projected earnings. Unapproved partners (e.g. Meesho while pending approval) automatically compute as ₹0.
              </p>
            </div>
            <button
              type="button"
              onClick={() => updateConfig(DEFAULT_COMMISSION_CONFIG)}
              className="px-3 py-1.5 rounded-lg bg-[#F3F0EA] text-xs font-medium text-[#111111]"
            >
              Reset Defaults
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label htmlFor="conv-rate" className="block text-xs text-[#5C5852] mb-1">
                Assumed Conversion Rate (%)
              </label>
              <input
                id="conv-rate"
                type="number"
                min={0}
                max={100}
                step={0.5}
                value={config.conversionRatePercent}
                onChange={(e) =>
                  updateConfig({
                    ...config,
                    conversionRatePercent: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="w-full px-3 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm font-mono"
              />
            </div>
            {(['Amazon', 'Flipkart', 'Meesho'] as const).map((plat) => (
              <div key={plat}>
                <label htmlFor={`rate-${plat}`} className="block text-xs text-[#5C5852] mb-1">
                  {plat} Commission (%)
                </label>
                <input
                  id={`rate-${plat}`}
                  type="number"
                  min={0}
                  max={50}
                  step={0.5}
                  value={config.platformRatesPercent[plat]}
                  onChange={(e) =>
                    updateConfig({
                      ...config,
                      platformRatesPercent: {
                        ...config.platformRatesPercent,
                        [plat]: Math.max(0, Number(e.target.value) || 0),
                      },
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm font-mono"
                />
              </div>
            ))}
          </div>
        </div>

        {/* 7-Day Trend + Category Views */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl bg-white border border-black/10 p-6">
            <h2 className="font-display text-lg font-semibold text-[#111111] mb-4">
              7-Day Click Trend
            </h2>
            <div className="space-y-3">
              {summary.dailyTrend.map((day) => (
                <div key={day.date} className="space-y-1 text-xs">
                  <div className="flex justify-between font-mono text-[#5C5852]">
                    <span>{day.date}</span>
                    <span>
                      {day.views} views ·{' '}
                      <strong className="text-[#FF5532]">{day.outbound} clicks</strong>
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#F3F0EA] overflow-hidden flex">
                    <div
                      className="h-full bg-[#111111]"
                      style={{ width: `${Math.round((day.views / maxDailyCount) * 100)}%` }}
                    />
                  </div>
                  <div className="h-1.5 rounded-full bg-[#F3F0EA] overflow-hidden flex">
                    <div
                      className="h-full bg-[#FF5532]"
                      style={{ width: `${Math.round((day.outbound / maxDailyCount) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl bg-white border border-black/10 p-6">
            <h2 className="font-display text-lg font-semibold text-[#111111] mb-4">
              Popular Categories
            </h2>
            {categoryBreakdown.length === 0 ? (
              <p className="text-sm text-[#5C5852]">
                No category view events recorded yet.
              </p>
            ) : (
              <div className="divide-y divide-black/10">
                {categoryBreakdown.map(([slug, count]) => (
                  <div
                    key={slug}
                    className="flex items-center justify-between py-2.5 text-sm"
                  >
                    <span className="text-[#111111] font-mono">{slug}</span>
                    <span className="font-mono text-[#5C5852] tabular-nums">
                      {count} views
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Retailer Performance Comparison */}
        <div className="rounded-xl bg-white border border-black/10 p-6">
          <h2 className="font-display text-lg font-semibold text-[#111111] mb-4">
            Retailer Performance Comparison
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-black/10 text-xs text-[#5C5852]">
                <tr>
                  <th className="py-3 pr-4 font-medium">Retailer</th>
                  <th className="py-3 px-4 font-medium">Partner Status</th>
                  <th className="py-3 px-4 font-medium text-right">Views</th>
                  <th className="py-3 px-4 font-medium text-right">Outbound Clicks</th>
                  <th className="py-3 px-4 font-medium text-right">CTR</th>
                  <th className="py-3 px-4 font-medium text-right">Avg Ticket</th>
                  <th className="py-3 pl-4 font-medium text-right">Est. Commission</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/10">
                {summary.platformMetrics.map((row) => (
                  <tr key={row.platform} className="hover:bg-[#FAF8F5]">
                    <td className="py-3 pr-4 font-medium text-[#111111]">{row.platform}</td>
                    <td className="py-3 px-4 text-xs">
                      <span
                        className={`font-mono ${
                          row.isApproved ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {row.isApproved ? `Approved (${row.ratePercent}%)` : 'Pending Approval (0%)'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{row.views}</td>
                    <td className="py-3 px-4 text-right font-mono text-[#FF5532] tabular-nums">
                      {row.outbound}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {row.ctrPercent}%
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {formatINR(row.avgProductPrice)}
                    </td>
                    <td className="py-3 pl-4 text-right font-mono font-semibold tabular-nums">
                      {formatINR(row.estimatedCommission)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Top Performing Products */}
        <div className="rounded-xl bg-white border border-black/10 p-6">
          <h2 className="font-display text-lg font-semibold text-[#111111] mb-4">
            Top Performing Products
          </h2>
          {summary.productMetrics.length === 0 ? (
            <p className="text-sm text-[#5C5852]">
              No product performance events recorded yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-black/10 text-xs text-[#5C5852]">
                  <tr>
                    <th className="py-3 pr-4 font-medium">Product</th>
                    <th className="py-3 px-4 font-medium">Platform</th>
                    <th className="py-3 px-4 font-medium text-right">Views</th>
                    <th className="py-3 px-4 font-medium text-right">Clicks</th>
                    <th className="py-3 px-4 font-medium text-right">CTR</th>
                    <th className="py-3 pl-4 font-medium text-right">Est. Commission</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/10">
                  {summary.productMetrics.slice(0, 12).map(({ product, views, outbound, ctrPercent, estimatedCommission }) => (
                    <tr key={product.id} className="hover:bg-[#FAF8F5]">
                      <td className="py-3 pr-4 text-[#111111] font-medium">
                        {product.name}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#5C5852]">
                        {product.platform}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-[#111111] tabular-nums">
                        {views}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-[#FF5532] tabular-nums">
                        {outbound}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {ctrPercent}%
                      </td>
                      <td className="py-3 pl-4 text-right font-mono font-semibold tabular-nums">
                        {formatINR(estimatedCommission)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}

