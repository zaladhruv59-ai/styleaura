import type { Product, ShoppingPlatform, UserStyleCollection } from '../types';
import { getNormalizedProductOffers } from './affiliateTools';

export interface RecommendedProductItem {
  product: Product;
  score: number;
  reasons: string[];
}

export interface RecommendationFilterOptions {
  maxBudget?: number;
  preferredPlatform?: ShoppingPlatform | 'all';
  limit?: number;
}

export function recommendSimilarProducts(
  target: Product,
  catalog: Product[],
  options: RecommendationFilterOptions = {},
): RecommendedProductItem[] {
  const { maxBudget, preferredPlatform = 'all', limit = 4 } = options;

  const targetOffers = getNormalizedProductOffers(target);
  const targetBestPrice = Math.min(...targetOffers.map((o) => o.currentPrice));

  const scored: RecommendedProductItem[] = [];

  for (const candidate of catalog) {
    if (candidate.id === target.id || candidate.status !== 'published') continue;

    const offers = getNormalizedProductOffers(candidate);
    const bestPrice = Math.min(...offers.map((o) => o.currentPrice));

    if (typeof maxBudget === 'number' && maxBudget > 0 && bestPrice > maxBudget) {
      continue;
    }

    if (
      preferredPlatform !== 'all' &&
      !offers.some((o) => o.platform === preferredPlatform)
    ) {
      continue;
    }

    let score = 0;
    const reasons: string[] = [];

    if (candidate.categoryId === target.categoryId || candidate.categorySlug === target.categorySlug) {
      score += 42;
      reasons.push(`Same category (${candidate.categoryName || candidate.categorySlug})`);
    }

    if (
      candidate.subcategory &&
      target.subcategory &&
      candidate.subcategory.toLowerCase() === target.subcategory.toLowerCase()
    ) {
      score += 18;
      if (reasons.length === 0) reasons.push(candidate.subcategory);
    }

    if (
      candidate.brand &&
      target.brand &&
      candidate.brand.toLowerCase() === target.brand.toLowerCase()
    ) {
      score += 20;
      reasons.push(`Same maker (${candidate.brand})`);
    }

    if (targetBestPrice > 0) {
      const priceDiffRatio = Math.abs(bestPrice - targetBestPrice) / targetBestPrice;
      if (priceDiffRatio <= 0.25) {
        score += 22;
        reasons.push('Similar budget');
      } else if (priceDiffRatio <= 0.5) {
        score += 10;
      }
    }

    if (offers.length > 1) {
      score += 8;
      reasons.push(`${offers.length} retailer options`);
    }

    if (candidate.isTrending) score += 6;
    if (candidate.isFeatured) score += 4;
    if ((candidate.discountPercent ?? 0) >= 25) score += 5;

    if (score > 0 || reasons.length > 0) {
      scored.push({
        product: candidate,
        score,
        reasons: reasons.slice(0, 2),
      });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score || a.product.currentPrice - b.product.currentPrice)
    .slice(0, limit);
}

export function recommendPersonalizedProducts(
  catalog: Product[],
  wishlistIds: string[],
  userCollections: UserStyleCollection[],
  options: RecommendationFilterOptions = {},
): RecommendedProductItem[] {
  const { maxBudget, preferredPlatform = 'all', limit = 6 } = options;

  const savedSet = new Set<string>(wishlistIds);
  for (const col of userCollections) {
    for (const pid of col.productIds) savedSet.add(pid);
  }

  const published = catalog.filter((p) => p.status === 'published');
  const savedProducts = published.filter((p) => savedSet.has(p.id));

  // Build preference profile from saved products
  const categoryWeights = new Map<string, number>();
  const brandWeights = new Map<string, number>();
  let totalSavedPrice = 0;

  for (const item of savedProducts) {
    categoryWeights.set(item.categorySlug, (categoryWeights.get(item.categorySlug) ?? 0) + 1);
    if (item.brand) {
      const b = item.brand.toLowerCase();
      brandWeights.set(b, (brandWeights.get(b) ?? 0) + 1);
    }
    totalSavedPrice += item.currentPrice;
  }

  const avgSavedPrice = savedProducts.length > 0 ? totalSavedPrice / savedProducts.length : 0;

  const candidates = published.filter((p) => {
    if (savedSet.has(p.id)) return false;
    const offers = getNormalizedProductOffers(p);
    const bestPrice = Math.min(...offers.map((o) => o.currentPrice));
    if (typeof maxBudget === 'number' && maxBudget > 0 && bestPrice > maxBudget) return false;
    if (preferredPlatform !== 'all' && !offers.some((o) => o.platform === preferredPlatform)) {
      return false;
    }
    return true;
  });

  const scored: RecommendedProductItem[] = candidates.map((product) => {
    let score = 0;
    const reasons: string[] = [];

    const catCount = categoryWeights.get(product.categorySlug) ?? 0;
    if (catCount > 0) {
      score += 36 + catCount * 6;
      reasons.push(`Matches your ${product.categoryName || product.categorySlug} interest`);
    }

    if (product.brand && brandWeights.has(product.brand.toLowerCase())) {
      score += 22;
      reasons.push(`Brand you saved (${product.brand})`);
    }

    if (avgSavedPrice > 0) {
      const diffRatio = Math.abs(product.currentPrice - avgSavedPrice) / avgSavedPrice;
      if (diffRatio <= 0.35) {
        score += 18;
        reasons.push('Fits your typical budget');
      }
    }

    if (typeof maxBudget === 'number' && maxBudget > 0 && product.currentPrice <= maxBudget) {
      score += 12;
      if (reasons.length === 0) reasons.push(`Under ₹${maxBudget.toLocaleString('en-IN')}`);
    }

    const offers = getNormalizedProductOffers(product);
    if (offers.length > 1) {
      score += 8;
      reasons.push(`Compare ${offers.length} retailers`);
    }

    if (product.isFeatured) score += 8;
    if (product.isTrending) score += 6;
    if (reasons.length === 0) {
      reasons.push(product.isTrending ? 'Trending pick' : 'Editorial highlight');
    }

    return { product, score, reasons: reasons.slice(0, 2) };
  });

  return scored
    .sort((a, b) => b.score - a.score || (b.product.clickCount ?? 0) - (a.product.clickCount ?? 0))
    .slice(0, limit);
}

export function validateBackupSnapshot(raw: unknown): {
  valid: boolean;
  errors: string[];
  counts: {
    products: number;
    categories: number;
    collections: number;
    banners: number;
    legalPages: number;
    affiliatePartners: number;
  };
} {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object') {
    return {
      valid: false,
      errors: ['Backup payload must be a JSON object.'],
      counts: { products: 0, categories: 0, collections: 0, banners: 0, legalPages: 0, affiliatePartners: 0 },
    };
  }

  const obj = raw as Record<string, unknown>;
  const root =
    obj.snapshot && typeof obj.snapshot === 'object'
      ? (obj.snapshot as Record<string, unknown>)
      : obj;

  const products = Array.isArray(root.products) ? root.products : [];
  const categories = Array.isArray(root.categories) ? root.categories : [];
  const collections = Array.isArray(root.collections) ? root.collections : [];
  const banners = Array.isArray(root.banners) ? root.banners : [];
  const legalPages = Array.isArray(root.legalPages) ? root.legalPages : [];
  const affiliatePartners = Array.isArray(root.affiliatePartners) ? root.affiliatePartners : [];

  if (!Array.isArray(root.products)) errors.push('Missing "products" array.');
  if (!Array.isArray(root.categories)) errors.push('Missing "categories" array.');

  for (let i = 0; i < products.length; i++) {
    const p = products[i] as Record<string, unknown>;
    if (!p || typeof p !== 'object') {
      errors.push(`Product[${i}] is not an object.`);
      continue;
    }
    if (typeof p.name !== 'string' || !p.name.trim()) {
      errors.push(`Product[${i}] is missing a valid name.`);
    }
    if (typeof p.slug !== 'string' || !/^[a-z0-9-]+$/.test(p.slug)) {
      errors.push(`Product[${i}] has invalid slug.`);
    }
    if (typeof p.currentPrice !== 'number' || p.currentPrice < 0) {
      errors.push(`Product[${i}] has invalid currentPrice.`);
    }
    if (typeof p.affiliateUrl !== 'string' || p.affiliateUrl.trim().length < 8) {
      errors.push(`Product[${i}] has invalid affiliateUrl.`);
    }
  }

  for (let i = 0; i < categories.length; i++) {
    const c = categories[i] as Record<string, unknown>;
    if (!c || typeof c !== 'object' || typeof c.name !== 'string' || typeof c.slug !== 'string') {
      errors.push(`Category[${i}] is missing name or slug.`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    counts: {
      products: products.length,
      categories: categories.length,
      collections: collections.length,
      banners: banners.length,
      legalPages: legalPages.length,
      affiliatePartners: affiliatePartners.length,
    },
  };
}
