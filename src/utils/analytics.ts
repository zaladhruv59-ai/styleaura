import type {
  AffiliateClickEvent,
  AffiliatePartnerConfig,
  AnalyticsCommissionConfig,
  Product,
  ProductClickEvent,
  ShoppingPlatform,
} from '../types';

export const DEFAULT_COMMISSION_CONFIG: AnalyticsCommissionConfig = {
  conversionRatePercent: 2.5,
  platformRatesPercent: {
    Amazon: 5.0,
    Flipkart: 4.5,
    Meesho: 0,
  },
};

export interface RetailerPerformanceMetric {
  platform: ShoppingPlatform;
  views: number;
  outbound: number;
  ctrPercent: number;
  avgProductPrice: number;
  estimatedCommission: number;
  isApproved: boolean;
  ratePercent: number;
}

export interface ProductPerformanceMetric {
  product: Product;
  views: number;
  outbound: number;
  ctrPercent: number;
  estimatedCommission: number;
}

export interface DailyClickBucket {
  date: string;
  label: string;
  views: number;
  outbound: number;
}

function toDateKey(raw: unknown): string | null {
  if (!raw) return null;
  let d: Date | null = null;
  if (typeof raw === 'string') {
    const ms = Date.parse(raw);
    if (!Number.isNaN(ms)) d = new Date(ms);
  } else if (
    typeof raw === 'object' &&
    raw !== null &&
    'toDate' in raw &&
    typeof (raw as { toDate: () => Date }).toDate === 'function'
  ) {
    d = (raw as { toDate: () => Date }).toDate();
  } else if (
    typeof raw === 'object' &&
    raw !== null &&
    'seconds' in raw &&
    typeof (raw as { seconds: number }).seconds === 'number'
  ) {
    d = new Date((raw as { seconds: number }).seconds * 1000);
  }
  if (!d) return null;
  return d.toISOString().slice(0, 10);
}

export function buildAnalyticsSummary(
  products: Product[],
  productClicks: ProductClickEvent[],
  affiliateClicks: AffiliateClickEvent[],
  partners: AffiliatePartnerConfig[],
  config: AnalyticsCommissionConfig = DEFAULT_COMMISSION_CONFIG,
  nowMs = Date.now(),
): {
  totalViews: number;
  totalOutbound: number;
  overallCtrPercent: number;
  totalEstimatedCommission: number;
  platformMetrics: RetailerPerformanceMetric[];
  productMetrics: ProductPerformanceMetric[];
  dailyTrend: DailyClickBucket[];
} {
  const productMap = new Map<string, Product>();
  for (const p of products) {
    productMap.set(p.id, p);
  }

  const partnerMap = new Map<ShoppingPlatform, AffiliatePartnerConfig>();
  for (const partner of partners) {
    if (
      partner.platformKey === 'Amazon' ||
      partner.platformKey === 'Flipkart' ||
      partner.platformKey === 'Meesho'
    ) {
      partnerMap.set(partner.platformKey, partner);
    }
  }

  const conversionFactor = Math.max(0, config.conversionRatePercent) / 100;
  const platforms: ShoppingPlatform[] = ['Amazon', 'Flipkart', 'Meesho'];

  const platformMetrics: RetailerPerformanceMetric[] = platforms.map((platform) => {
    const partner = partnerMap.get(platform);
    const isApproved =
      partner?.accountStatus === 'approved' ||
      (!partner && platform !== 'Meesho');
    const ratePercent = isApproved
      ? Math.max(0, config.platformRatesPercent[platform] ?? 0)
      : 0;

    const views = productClicks.filter((c) => c.platform === platform).length;
    const outboundClicks = affiliateClicks.filter((c) => c.platform === platform);
    const outbound = outboundClicks.length;
    const ctrPercent = views > 0 ? Math.round((outbound / views) * 1000) / 10 : 0;

    const platformProducts = products.filter((p) => p.platform === platform);
    const avgProductPrice =
      platformProducts.length > 0
        ? Math.round(
            platformProducts.reduce((sum, p) => sum + p.currentPrice, 0) /
              platformProducts.length,
          )
        : 0;

    const grossValue = outboundClicks.reduce((sum, clk) => {
      const prod = productMap.get(clk.productId);
      return sum + (prod?.currentPrice ?? avgProductPrice);
    }, 0);

    const estimatedCommission = Math.round(
      grossValue * conversionFactor * (ratePercent / 100),
    );

    return {
      platform,
      views,
      outbound,
      ctrPercent,
      avgProductPrice,
      estimatedCommission,
      isApproved,
      ratePercent,
    };
  });

  const productMetrics: ProductPerformanceMetric[] = products
    .map((product) => {
      const views = productClicks.filter((c) => c.productId === product.id).length;
      const clicks = affiliateClicks.filter((c) => c.productId === product.id);
      const outbound = clicks.length;
      const ctrPercent = views > 0 ? Math.round((outbound / views) * 1000) / 10 : 0;

      const estCommission = clicks.reduce((sum, clk) => {
        const partner = partnerMap.get(clk.platform);
        const approved =
          partner?.accountStatus === 'approved' ||
          (!partner && clk.platform !== 'Meesho');
        if (!approved) return sum;
        const rate = Math.max(0, config.platformRatesPercent[clk.platform] ?? 0) / 100;
        return sum + product.currentPrice * conversionFactor * rate;
      }, 0);

      return {
        product,
        views,
        outbound,
        ctrPercent,
        estimatedCommission: Math.round(estCommission),
      };
    })
    .sort(
      (a, b) =>
        b.outbound * 3 + b.views - (a.outbound * 3 + a.views),
    );

  // Build 7-day timeline
  const dailyMap = new Map<string, { views: number; outbound: number }>();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(nowMs - i * 86_400_000).toISOString().slice(0, 10);
    dailyMap.set(d, { views: 0, outbound: 0 });
  }
  for (const clk of productClicks) {
    const key = toDateKey(clk.createdAt);
    if (key && dailyMap.has(key)) {
      dailyMap.get(key)!.views += 1;
    }
  }
  for (const clk of affiliateClicks) {
    const key = toDateKey(clk.createdAt);
    if (key && dailyMap.has(key)) {
      dailyMap.get(key)!.outbound += 1;
    }
  }
  const dailyTrend: DailyClickBucket[] = Array.from(dailyMap.entries()).map(
    ([date, counts]) => ({
      date,
      label: date.slice(5),
      views: counts.views,
      outbound: counts.outbound,
    }),
  );

  const totalViews = productClicks.length;
  const totalOutbound = affiliateClicks.length;
  const overallCtrPercent =
    totalViews > 0 ? Math.round((totalOutbound / totalViews) * 1000) / 10 : 0;
  const totalEstimatedCommission = platformMetrics.reduce(
    (sum, p) => sum + p.estimatedCommission,
    0,
  );

  return {
    totalViews,
    totalOutbound,
    overallCtrPercent,
    totalEstimatedCommission,
    platformMetrics,
    productMetrics,
    dailyTrend,
  };
}
