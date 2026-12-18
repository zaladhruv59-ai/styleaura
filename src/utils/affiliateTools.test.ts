import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyAffiliateTagToUrl,
  auditProductCatalog,
  getNormalizedProductOffers,
} from './affiliateTools';
import { buildDefaultAffiliatePartners } from './compliance';
import type { Product } from '../types';

const PARTNERS = buildDefaultAffiliatePartners();

const SAMPLE_PRODUCTS: Product[] = [
  {
    id: 'p1',
    name: 'Aether Reference Headphones',
    slug: 'aether-reference-headphones',
    description: 'Studio headphones.',
    categoryId: 'cat-1',
    categorySlug: 'electronics',
    platform: 'Amazon',
    currentPrice: 8999,
    originalPrice: 12999,
    mainImageUrl: '/src/assets/images/sample.jpg',
    affiliateUrl: 'https://www.amazon.in/dp/B012345678?tag=styleaura-21',
    lastPriceVerifiedAt: new Date().toISOString().slice(0, 10),
    retailerOffers: [
      {
        platform: 'Flipkart',
        affiliateUrl: 'https://www.flipkart.com/item/p/itm123',
        currentPrice: 9299,
        originalPrice: 12999,
      },
    ],
    status: 'published',
    isFeatured: true,
    isTrending: true,
  },
  {
    id: 'p2',
    name: 'Smoked Violet Serum',
    slug: 'smoked-violet-serum',
    description: 'Barrier serum.',
    categoryId: 'cat-2',
    categorySlug: 'beauty',
    platform: 'Meesho',
    currentPrice: 449,
    mainImageUrl: '/src/assets/images/sample2.jpg',
    affiliateUrl: 'https://www.meesho.com/serum/p/123',
    status: 'published',
    isFeatured: false,
    isTrending: false,
  },
  {
    id: 'p3',
    name: 'Broken Domain Item',
    slug: 'broken-domain-item',
    description: 'Bad link.',
    categoryId: 'cat-1',
    categorySlug: 'electronics',
    platform: 'Amazon',
    currentPrice: 1999,
    originalPrice: 1500,
    mainImageUrl: '/src/assets/images/sample3.jpg',
    affiliateUrl: 'https://evil-phish.example.com/dp/123',
    status: 'published',
    isFeatured: false,
    isTrending: false,
  },
];

test('applyAffiliateTagToUrl appends configured tag for approved domains and blocks pending partners', () => {
  const resAmazon = applyAffiliateTagToUrl(
    'https://www.amazon.in/dp/B00000001?ref=editorial',
    'Amazon',
    PARTNERS,
    true,
  );
  assert.equal(resAmazon.applied, true);
  assert.equal(
    resAmazon.url,
    'https://www.amazon.in/dp/B00000001?ref=editorial&tag=styleaura-21',
  );

  const resFlipkart = applyAffiliateTagToUrl(
    'https://www.flipkart.com/watch/p/itm123',
    'Flipkart',
    PARTNERS,
    false,
  );
  assert.equal(resFlipkart.applied, true);
  assert.equal(
    resFlipkart.url,
    'https://www.flipkart.com/watch/p/itm123?affid=styleaura',
  );

  // Pending partner (Meesho) must NOT auto-append affiliate tags
  const resMeesho = applyAffiliateTagToUrl(
    'https://www.meesho.com/serum/p/abc',
    'Meesho',
    PARTNERS,
    true,
  );
  assert.equal(resMeesho.applied, false);

  // Unapproved domain for Amazon must be rejected
  const resForeign = applyAffiliateTagToUrl(
    'https://unknown-store.example/item',
    'Amazon',
    PARTNERS,
    true,
  );
  assert.equal(resForeign.applied, false);
});

test('getNormalizedProductOffers combines primary listing with extra retailer offers cleanly', () => {
  const offers = getNormalizedProductOffers(SAMPLE_PRODUCTS[0]);
  assert.equal(offers.length, 2);
  assert.equal(offers[0].platform, 'Amazon');
  assert.equal(offers[1].platform, 'Flipkart');
  assert.equal(offers[1].currentPrice, 9299);
});

test('auditProductCatalog flags missing tags, stale prices, unapproved domains, and price inconsistencies', () => {
  const summary = auditProductCatalog(SAMPLE_PRODUCTS, PARTNERS, Date.now(), 14);
  assert.equal(summary.totalProducts, 3);
  assert.equal(summary.totalOffersChecked, 4);
  assert.equal(summary.criticalCount, 1); // p3 unapproved domain
  assert.ok(summary.missingTagCount >= 1); // p1 Flipkart secondary offer missing affid
  assert.ok(summary.staleCount >= 2); // p2 & p3 lack lastPriceVerifiedAt
  assert.ok(
    summary.findings.some(
      (f) => f.productId === 'p1' && f.code === 'MISSING_TRACKING_TAG',
    ),
  );
  assert.ok(
    summary.findings.some(
      (f) => f.productId === 'p3' && f.code === 'PRICE_INCONSISTENCY',
    ),
  );
});
