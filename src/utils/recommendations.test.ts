import test from 'node:test';
import assert from 'node:assert/strict';
import {
  recommendPersonalizedProducts,
  recommendSimilarProducts,
  validateBackupSnapshot,
} from './recommendations.ts';
import type { Product, UserStyleCollection } from '../types/index.ts';

function makeProduct(overrides: Partial<Product>): Product {
  return {
    id: 'p-1',
    name: 'Test Product',
    slug: 'test-product',
    description: 'Clean tested editorial item description.',
    categoryId: 'cat-1',
    categorySlug: 'electronics',
    categoryName: 'Electronics',
    brand: 'Aether',
    platform: 'Amazon',
    currentPrice: 4000,
    mainImageUrl: '/src/assets/images/product_obsidian_headphones_1797444792464.jpg',
    affiliateUrl: 'https://www.amazon.in/dp/B001?tag=styleaura-21',
    status: 'published',
    isFeatured: false,
    isTrending: false,
    ...overrides,
  };
}

test('recommendSimilarProducts prioritizes same category, brand, and similar budget', () => {
  const target = makeProduct({ id: 'target', categorySlug: 'electronics', brand: 'Aether', currentPrice: 5000 });
  const closeMatch = makeProduct({ id: 'close', categorySlug: 'electronics', brand: 'Aether', currentPrice: 4800 });
  const diffCat = makeProduct({ id: 'diff', categoryId: 'cat-2', categorySlug: 'footwear', brand: 'Other', currentPrice: 12000, isFeatured: true });

  const results = recommendSimilarProducts(target, [target, diffCat, closeMatch], { limit: 2 });
  assert.equal(results.length, 2);
  assert.equal(results[0].product.id, 'close');
  assert.ok(results[0].reasons.length >= 1);
});

test('recommendSimilarProducts respects maxBudget and preferredPlatform filters', () => {
  const target = makeProduct({ id: 'target', categorySlug: 'electronics', currentPrice: 5000 });
  const overBudget = makeProduct({ id: 'over', categorySlug: 'electronics', currentPrice: 9000, platform: 'Flipkart' });
  const match = makeProduct({ id: 'ok', categorySlug: 'electronics', currentPrice: 2400, platform: 'Flipkart' });

  const results = recommendSimilarProducts(target, [target, overBudget, match], {
    maxBudget: 3000,
    preferredPlatform: 'Flipkart',
  });
  assert.equal(results.length, 1);
  assert.equal(results[0].product.id, 'ok');
});

test('recommendPersonalizedProducts excludes saved items and ranks matching categories highest', () => {
  const saved = makeProduct({ id: 'saved', categorySlug: 'accessories', brand: 'Horologium', currentPrice: 4500 });
  const col: UserStyleCollection = { id: 'c1', name: 'Watches', productIds: ['saved'] };
  const match = makeProduct({ id: 'match', categorySlug: 'accessories', brand: 'Horologium', currentPrice: 4700 });
  const unrelated = makeProduct({ id: 'unrel', categoryId: 'cat-3', categorySlug: 'beauty', brand: 'Bio', currentPrice: 500 });

  const recs = recommendPersonalizedProducts([saved, unrelated, match], ['saved'], [col]);
  assert.equal(recs.length, 2);
  assert.equal(recs[0].product.id, 'match');
});

test('validateBackupSnapshot accepts valid schema and rejects malformed payloads', () => {
  const valid = validateBackupSnapshot({
    snapshot: {
      products: [makeProduct({})],
      categories: [{ id: 'cat-1', name: 'Electronics', slug: 'electronics' }],
      collections: [],
      banners: [],
      legalPages: [],
      affiliatePartners: [],
    },
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.counts.products, 1);

  const bad = validateBackupSnapshot({
    snapshot: {
      products: [{ name: '', slug: 'BAD SLUG!', currentPrice: -1, affiliateUrl: 'bad' }],
      categories: [],
    },
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.length >= 3);
});
