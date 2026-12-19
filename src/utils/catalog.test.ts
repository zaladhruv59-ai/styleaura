import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildComparisonMatrix,
  calculateDiscountPercent,
  filterAndSortProducts,
  formatFirestoreErrorMessage,
  isValidPersistedImageUrl,
  slugify,
  sortProductsNewestFirst,
  validateAffiliateUrl,
  validateImageUploadFile,
  validateProductPayloadForSave,
  validateSafeHref,
} from './catalog';
import type { Product } from '../types';

const SAMPLE_PRODUCTS: Product[] = [
  {
    id: 'p1',
    name: 'Aether ANC Headphones',
    slug: 'aether-anc-headphones',
    description: 'Active noise cancelling titanium wireless headphones.',
    categoryId: 'cat-electronics',
    categorySlug: 'electronics',
    categoryName: 'Electronics',
    brand: 'Aether',
    platform: 'Amazon',
    currentPrice: 8999,
    originalPrice: 12999,
    rating: 4.8,
    reviewCount: 412,
    mainImageUrl: '/src/assets/images/sample1.jpg',
    affiliateUrl: 'https://www.amazon.in/dp/B000000001?tag=aetheria-21',
    status: 'published',
    isFeatured: true,
    isTrending: true,
    clickCount: 250,
    affiliateClickCount: 64,
    specifications: [
      { label: 'Battery Life', value: '45 hours' },
      { label: 'Driver', value: '40mm Titanium' },
    ],
    variants: [{ name: 'Finish', options: ['Obsidian', 'Silver'] }],
  },
  {
    id: 'p2',
    name: 'Monolith Chrono Watch',
    slug: 'monolith-chrono-watch',
    description: 'Sapphire crystal steel chronograph.',
    categoryId: 'cat-accessories',
    categorySlug: 'accessories',
    categoryName: 'Accessories',
    brand: 'Horologium',
    platform: 'Flipkart',
    currentPrice: 4499,
    originalPrice: 5999,
    rating: 4.5,
    reviewCount: 180,
    mainImageUrl: '/src/assets/images/sample2.jpg',
    affiliateUrl: 'https://www.flipkart.com/watch/p/itm123?affid=aetheria',
    status: 'published',
    isFeatured: false,
    isTrending: true,
    clickCount: 190,
    affiliateClickCount: 40,
    specifications: [{ label: 'Battery Life', value: 'Automatic' }],
  },
  {
    id: 'p3',
    name: 'Smoked Violet Serum',
    slug: 'smoked-violet-serum',
    description: 'Botanical barrier repair serum.',
    categoryId: 'cat-beauty',
    categorySlug: 'beauty-and-personal-care',
    categoryName: 'Beauty & Personal Care',
    brand: 'Velora',
    platform: 'Meesho',
    currentPrice: 449,
    rating: 4.2,
    reviewCount: 95,
    mainImageUrl: '/src/assets/images/sample3.jpg',
    affiliateUrl: 'https://www.meesho.com/serum/p/abc99',
    status: 'published',
    isFeatured: false,
    isTrending: false,
    clickCount: 110,
    affiliateClickCount: 19,
  },
];

test('slugify generates clean URL slugs', () => {
  assert.equal(slugify("Women's Fashion & Silk Blazer!"), 'womens-fashion-silk-blazer');
  assert.equal(slugify('  Chronograph   Watch 2026 '), 'chronograph-watch-2026');
});

test('calculateDiscountPercent computes discounts accurately', () => {
  assert.equal(calculateDiscountPercent(750, 1000), 25);
  assert.equal(calculateDiscountPercent(1000, 900), 0);
  assert.equal(calculateDiscountPercent(500, undefined), 0);
});

test('validateAffiliateUrl rejects javascript/localhost and normalizes https', () => {
  assert.equal(validateAffiliateUrl('javascript:alert(1)').valid, false);
  assert.equal(validateAffiliateUrl('http://localhost:3000/test').valid, false);
  const ok = validateAffiliateUrl('https://www.amazon.in/dp/B012345678?tag=test-21');
  assert.equal(ok.valid, true);
  assert.equal(validateSafeHref('javascript:evil()'), '#');
  assert.equal(validateSafeHref('/categories/electronics'), '/categories/electronics');
});

test('validateImageUploadFile enforces format and size bounds', () => {
  assert.equal(validateImageUploadFile({ type: 'image/webp', size: 102400 }).valid, true);
  assert.equal(validateImageUploadFile({ type: '', name: 'photo.jpg', size: 204800 }).valid, true);
  assert.equal(validateImageUploadFile({ type: 'image/svg+xml', size: 1024 }).valid, false);
  assert.equal(validateImageUploadFile({ type: 'image/png', size: 9 * 1024 * 1024 }).valid, false);
});

test('isValidPersistedImageUrl rejects blob/data/empty URLs and accepts persisted storage URLs', () => {
  assert.equal(isValidPersistedImageUrl(''), false);
  assert.equal(isValidPersistedImageUrl('blob:http://localhost:3000/abc-123'), false);
  assert.equal(isValidPersistedImageUrl('data:image/png;base64,iVBORw0KGgo='), false);
  assert.equal(isValidPersistedImageUrl('/uploads/products/173456-abcdef.webp'), true);
  assert.equal(isValidPersistedImageUrl('/src/assets/images/sample.jpg'), true);
  assert.equal(
    isValidPersistedImageUrl('https://ik.imagekit.io/demo/styleaura/products/1.webp'),
    true,
  );
  assert.equal(
    isValidPersistedImageUrl('https://firebasestorage.googleapis.com/v0/b/demo/o/products%2F1.webp?alt=media'),
    true,
  );
});

test('filterAndSortProducts filters by platform, search, price, and sorts', () => {
  const byPlatform = filterAndSortProducts(SAMPLE_PRODUCTS, { platform: 'Meesho' });
  assert.equal(byPlatform.length, 1);
  assert.equal(byPlatform[0].id, 'p3');

  const bySearch = filterAndSortProducts(SAMPLE_PRODUCTS, { search: 'titanium' });
  assert.equal(bySearch.length, 1);
  assert.equal(bySearch[0].id, 'p1');

  const priceAsc = filterAndSortProducts(SAMPLE_PRODUCTS, { sortBy: 'price-asc' });
  assert.deepEqual(
    priceAsc.map((p) => p.id),
    ['p3', 'p2', 'p1'],
  );
});

test('sortProductsNewestFirst and newest filter sort using updatedAt/createdAt timestamps', () => {
  const dated: Product[] = [
    { ...SAMPLE_PRODUCTS[0], id: 'old', updatedAt: { seconds: 1700000000 } },
    { ...SAMPLE_PRODUCTS[1], id: 'mid', createdAt: '2025-01-10T00:00:00.000Z' },
    { ...SAMPLE_PRODUCTS[2], id: 'new', updatedAt: { toMillis: () => 1800000000000 } },
  ];
  assert.deepEqual(
    sortProductsNewestFirst(dated).map((p) => p.id),
    ['new', 'mid', 'old'],
  );
  assert.deepEqual(
    filterAndSortProducts(dated, { sortBy: 'newest' }).map((p) => p.id),
    ['new', 'mid', 'old'],
  );
});

test('validateProductPayloadForSave catches Firestore rule limits before batch write', () => {
  const validBase = {
    name: 'Minimalist Ceramic Mug',
    slug: 'minimalist-ceramic-mug',
    description: 'Hand-finished stoneware mug.',
    categoryId: 'cat-home',
    categorySlug: 'home-decor',
    currentPrice: 699,
    mainImageUrl: 'https://ik.imagekit.io/demo/styleaura/products/mug.webp',
    affiliateUrl: 'https://www.amazon.in/dp/B099999999?tag=styleaura-21',
    galleryImages: Array.from({ length: 12 }, (_, idx) => ({
      url: `https://ik.imagekit.io/demo/styleaura/product-gallery/${idx}.webp`,
    })),
  };
  assert.equal(validateProductPayloadForSave(validBase).valid, true);

  assert.equal(
    validateProductPayloadForSave({
      ...validBase,
      galleryImages: Array.from({ length: 13 }, (_, idx) => ({
        url: `https://ik.imagekit.io/demo/styleaura/product-gallery/${idx}.webp`,
      })),
    }).valid,
    false,
  );
  assert.equal(
    validateProductPayloadForSave({ ...validBase, rating: 5.5 }).valid,
    false,
  );
  assert.equal(
    validateProductPayloadForSave({ ...validBase, categoryId: 'bad id with spaces' }).valid,
    false,
  );
  assert.equal(
    validateProductPayloadForSave({ ...validBase, mainImageUrl: 'blob:http://localhost/tmp' }).valid,
    false,
  );
});

test('formatFirestoreErrorMessage converts raw JSON errors into clear admin guidance', () => {
  const perm = formatFirestoreErrorMessage(
    new Error(
      JSON.stringify({
        error: 'Missing or insufficient permissions.',
        operationType: 'write',
        path: 'products/prod-123',
      }),
    ),
  );
  assert.match(perm, /Permission denied for products\/prod-123/);
  assert.match(perm, /verified admin account/);

  const offline = formatFirestoreErrorMessage(new Error('Failed to get document because the client is offline.'));
  assert.match(offline, /Database connection unavailable/);

  const indexErr = formatFirestoreErrorMessage(new Error('The query requires an index.'));
  assert.match(indexErr, /index/i);
});

test('buildComparisonMatrix aligns specs and marks missing fields clearly', () => {
  const matrix = buildComparisonMatrix([SAMPLE_PRODUCTS[0], SAMPLE_PRODUCTS[2]]);
  const batteryRow = matrix.find((r) => r.label === 'Battery Life');
  assert.ok(batteryRow);
  assert.deepEqual(batteryRow.values, ['45 hours', 'Not specified']);
  const discountRow = matrix.find((r) => r.label === 'Listed Discount');
  assert.ok(discountRow);
  assert.deepEqual(discountRow.values, ['31% off', 'No discount listed']);
});
