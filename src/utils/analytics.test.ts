import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAnalyticsSummary, DEFAULT_COMMISSION_CONFIG } from './analytics.ts';
import { buildDefaultAffiliatePartners } from './compliance.ts';
import type { AffiliateClickEvent, Product, ProductClickEvent } from '../types/index.ts';

test('buildAnalyticsSummary computes CTR, daily buckets, and conservative commissions (0 for unapproved Meesho)', () => {
  const partners = buildDefaultAffiliatePartners();
  const products: Product[] = [
    {
      id: 'p1',
      name: 'Headphones',
      slug: 'headphones',
      description: 'Desc',
      categoryId: 'c1',
      categorySlug: 'electronics',
      platform: 'Amazon',
      currentPrice: 10000,
      mainImageUrl: '/a.jpg',
      affiliateUrl: 'https://www.amazon.in/dp/B1',
      status: 'published',
      isFeatured: true,
      isTrending: true,
    },
    {
      id: 'p2',
      name: 'Serum',
      slug: 'serum',
      description: 'Desc',
      categoryId: 'c2',
      categorySlug: 'beauty',
      platform: 'Meesho',
      currentPrice: 500,
      mainImageUrl: '/b.jpg',
      affiliateUrl: 'https://www.meesho.com/p/1',
      status: 'published',
      isFeatured: false,
      isTrending: false,
    },
  ];

  const now = Date.UTC(2026, 11, 18, 12, 0, 0);
  const views: ProductClickEvent[] = [
    { id: 'v1', productId: 'p1', platform: 'Amazon', createdAt: '2026-12-18T10:00:00Z' },
    { id: 'v2', productId: 'p1', platform: 'Amazon', createdAt: '2026-12-18T11:00:00Z' },
    { id: 'v3', productId: 'p2', platform: 'Meesho', createdAt: '2026-12-17T09:00:00Z' },
  ];
  const clicks: AffiliateClickEvent[] = [
    { id: 'c1', productId: 'p1', platform: 'Amazon', affiliateUrl: 'https://www.amazon.in/dp/B1', createdAt: '2026-12-18T10:05:00Z' },
    { id: 'c2', productId: 'p2', platform: 'Meesho', affiliateUrl: 'https://www.meesho.com/p/1', createdAt: '2026-12-17T09:05:00Z' },
  ];

  const summary = buildAnalyticsSummary(
    products,
    views,
    clicks,
    partners,
    {
      ...DEFAULT_COMMISSION_CONFIG,
      conversionRatePercent: 10,
      platformRatesPercent: { Amazon: 5, Flipkart: 4, Meesho: 5 },
    },
    now,
  );

  assert.equal(summary.totalViews, 3);
  assert.equal(summary.totalOutbound, 2);
  // Amazon: 1 click * ₹10,000 * 10% * 5% = ₹50
  const amazon = summary.platformMetrics.find((m) => m.platform === 'Amazon');
  assert.equal(amazon?.estimatedCommission, 50);
  // Meesho is pending_approval -> commission MUST stay 0 even if rate input > 0
  const meesho = summary.platformMetrics.find((m) => m.platform === 'Meesho');
  assert.equal(meesho?.estimatedCommission, 0);
  assert.equal(meesho?.isApproved, false);
  assert.equal(summary.dailyTrend.length, 7);
});
