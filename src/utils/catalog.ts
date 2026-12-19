import type { Product, ShoppingPlatform } from '../types';

export type SortOption =
  | 'featured'
  | 'newest'
  | 'price-asc'
  | 'price-desc'
  | 'popular';

export interface ProductFilterOptions {
  search?: string;
  categorySlug?: string;
  platform?: ShoppingPlatform | 'ALL';
  brand?: string;
  minPrice?: number;
  maxPrice?: number;
  minRating?: number;
  onlyFeatured?: boolean;
  onlyTrending?: boolean;
  sortBy?: SortOption;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export function calculateDiscountPercent(
  currentPrice: number,
  originalPrice?: number,
): number {
  if (!originalPrice || originalPrice <= currentPrice || originalPrice <= 0) {
    return 0;
  }
  const pct = Math.round(((originalPrice - currentPrice) / originalPrice) * 100);
  return Math.max(0, Math.min(99, pct));
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function validateAffiliateUrl(rawUrl: string): {
  valid: boolean;
  normalized?: string;
  error?: string;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, error: 'Affiliate URL is required.' };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { valid: false, error: 'URL must start with https:// or http://' };
    }
    if (
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname.endsWith('.local')
    ) {
      return { valid: false, error: 'Localhost URLs are not permitted.' };
    }
    return { valid: true, normalized: parsed.toString() };
  } catch {
    return { valid: false, error: 'Please enter a valid affiliate URL.' };
  }
}

export function validateSafeHref(rawUrl: string | undefined): string {
  if (!rawUrl) return '#';
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '#';
  }
  return '#';
}

const EXTENSION_TO_MIME: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

export function inferImageMimeType(file: { type?: string; name?: string }): string {
  const rawType = (file.type || '').trim().toLowerCase();
  if (rawType) {
    return rawType === 'image/jpg' ? 'image/jpeg' : rawType;
  }
  const lowerName = (file.name || '').trim().toLowerCase();
  const dotIdx = lowerName.lastIndexOf('.');
  if (dotIdx >= 0) {
    const ext = lowerName.slice(dotIdx);
    if (EXTENSION_TO_MIME[ext]) {
      return EXTENSION_TO_MIME[ext];
    }
  }
  return '';
}

export function validateImageUploadFile(file: {
  type: string;
  size: number;
  name?: string;
}): { valid: boolean; error?: string } {
  const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
  const effectiveType = inferImageMimeType(file);
  if (!allowed.includes(effectiveType)) {
    return {
      valid: false,
      error: 'Only JPG, JPEG, PNG, and WEBP image files are supported.',
    };
  }
  const maxBytes = 8 * 1024 * 1024;
  if (file.size <= 0 || file.size > maxBytes) {
    return {
      valid: false,
      error: 'Image size must be between 1 byte and 8 MB.',
    };
  }
  return { valid: true };
}

export function isValidPersistedImageUrl(rawUrl: string | undefined): rawUrl is string {
  if (!rawUrl) return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('blob:') ||
    lower.startsWith('data:') ||
    lower.startsWith('javascript:')
  ) {
    return false;
  }
  if (
    trimmed.startsWith('/uploads/') ||
    trimmed.startsWith('/src/assets/') ||
    trimmed.startsWith('/images/')
  ) {
    return trimmed.length > 8;
  }
  try {
    const parsed = new URL(trimmed);
    return (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      parsed.hostname.length > 0
    );
  } catch {
    return false;
  }
}

export function filterAndSortProducts(
  products: Product[],
  options: ProductFilterOptions = {},
): Product[] {
  const queryText = (options.search ?? '').trim().toLowerCase();

  const filtered = products.filter((p) => {
    if (options.categorySlug && options.categorySlug !== 'all') {
      if (p.categorySlug !== options.categorySlug) return false;
    }
    if (options.platform && options.platform !== 'ALL') {
      if (p.platform !== options.platform) return false;
    }
    if (options.brand && options.brand !== 'ALL') {
      if ((p.brand ?? '').toLowerCase() !== options.brand.toLowerCase()) return false;
    }
    if (typeof options.minPrice === 'number' && !Number.isNaN(options.minPrice)) {
      if (p.currentPrice < options.minPrice) return false;
    }
    if (typeof options.maxPrice === 'number' && !Number.isNaN(options.maxPrice)) {
      if (p.currentPrice > options.maxPrice) return false;
    }
    if (typeof options.minRating === 'number' && options.minRating > 0) {
      if ((p.rating ?? 0) < options.minRating) return false;
    }
    if (options.onlyFeatured && !p.isFeatured) return false;
    if (options.onlyTrending && !p.isTrending) return false;

    if (queryText) {
      const haystack = [
        p.name,
        p.brand ?? '',
        p.categoryName ?? '',
        p.categorySlug,
        p.subcategory ?? '',
        p.platform,
        p.description,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(queryText)) return false;
    }

    return true;
  });

  const sortBy = options.sortBy ?? 'featured';
  const sorted = [...filtered];

  sorted.sort((a, b) => {
    if (sortBy === 'price-asc') return a.currentPrice - b.currentPrice;
    if (sortBy === 'price-desc') return b.currentPrice - a.currentPrice;
    if (sortBy === 'popular') {
      const scoreA = (a.affiliateClickCount ?? 0) * 3 + (a.clickCount ?? 0);
      const scoreB = (b.affiliateClickCount ?? 0) * 3 + (b.clickCount ?? 0);
      return scoreB - scoreA;
    }
    if (sortBy === 'newest') {
      const tA = getTimestampMillis(a.createdAt) || getTimestampMillis(a.updatedAt);
      const tB = getTimestampMillis(b.createdAt) || getTimestampMillis(b.updatedAt);
      if (tB !== tA) return tB - tA;
      return b.id.localeCompare(a.id);
    }
    // featured default: featured first, then trending, then popularity, then newest
    const featDiff = Number(b.isFeatured) - Number(a.isFeatured);
    if (featDiff !== 0) return featDiff;
    const trendDiff = Number(b.isTrending) - Number(a.isTrending);
    if (trendDiff !== 0) return trendDiff;
    const clickDiff = (b.clickCount ?? 0) - (a.clickCount ?? 0);
    if (clickDiff !== 0) return clickDiff;
    const tA = getTimestampMillis(a.updatedAt) || getTimestampMillis(a.createdAt);
    const tB = getTimestampMillis(b.updatedAt) || getTimestampMillis(b.createdAt);
    if (tB !== tA) return tB - tA;
    return b.id.localeCompare(a.id);
  });

  return sorted;
}

export function sortProductsNewestFirst(products: Product[]): Product[] {
  return [...products].sort((a, b) => {
    const tA = getTimestampMillis(a.updatedAt) || getTimestampMillis(a.createdAt);
    const tB = getTimestampMillis(b.updatedAt) || getTimestampMillis(b.createdAt);
    if (tB !== tA) return tB - tA;
    return b.id.localeCompare(a.id);
  });
}

export const MAX_PRODUCT_GALLERY_IMAGES = 12;
export const MAX_PRODUCT_SPECIFICATIONS = 30;
export const MAX_PRODUCT_VARIANTS = 20;
export const MAX_PRODUCT_RETAILER_OFFERS = 6;

const VALID_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;

export function validateProductPayloadForSave(product: {
  name: string;
  slug: string;
  description?: string;
  categoryId: string;
  categorySlug: string;
  categoryName?: string;
  subcategory?: string;
  brand?: string;
  currentPrice: number;
  originalPrice?: number;
  rating?: number;
  reviewCount?: number;
  mainImageUrl: string;
  mainThumbnailUrl?: string;
  galleryImages?: Array<{ url: string; thumbnailUrl?: string; alt?: string }>;
  specifications?: Array<{ label: string; value: string }>;
  variants?: Array<{ name: string; options: string[] }>;
  affiliateUrl: string;
  retailerOffers?: Array<{ affiliateUrl: string; currentPrice: number }>;
  modelUrl?: string;
}): { valid: boolean; error?: string } {
  const name = product.name.trim();
  if (!name || name.length > 200) {
    return { valid: false, error: 'Product name must be between 1 and 200 characters.' };
  }
  const slug = product.slug.trim();
  if (!slug || slug.length > 220) {
    return { valid: false, error: 'URL slug must be between 1 and 220 characters.' };
  }
  if ((product.description ?? '').trim().length > 4000) {
    return { valid: false, error: 'Description cannot exceed 4,000 characters.' };
  }
  if (!VALID_ID_PATTERN.test(product.categoryId)) {
    return { valid: false, error: 'Please select a valid category before saving.' };
  }
  if (!product.categorySlug.trim() || product.categorySlug.trim().length > 120) {
    return { valid: false, error: 'Selected category has an invalid slug.' };
  }
  if ((product.categoryName ?? '').length > 120 || (product.subcategory ?? '').length > 120 || (product.brand ?? '').length > 120) {
    return { valid: false, error: 'Category, subcategory, and brand must be 120 characters or fewer.' };
  }
  if (!Number.isFinite(product.currentPrice) || product.currentPrice < 0) {
    return { valid: false, error: 'Please enter a valid non-negative price.' };
  }
  if (product.originalPrice !== undefined && (!Number.isFinite(product.originalPrice) || product.originalPrice < 0)) {
    return { valid: false, error: 'Original price must be a valid non-negative number.' };
  }
  if (product.rating !== undefined && (!Number.isFinite(product.rating) || product.rating < 0 || product.rating > 5)) {
    return { valid: false, error: 'Rating must be between 0 and 5.' };
  }
  if (product.reviewCount !== undefined && (!Number.isFinite(product.reviewCount) || product.reviewCount < 0)) {
    return { valid: false, error: 'Review count must be 0 or greater.' };
  }
  if (!isValidPersistedImageUrl(product.mainImageUrl)) {
    return { valid: false, error: 'Please upload a main product photograph.' };
  }
  if (product.mainImageUrl.trim().length > 1000) {
    return { valid: false, error: 'Main product image URL exceeds the 1,000-character limit.' };
  }
  if ((product.mainThumbnailUrl ?? '').trim().length > 1000) {
    return { valid: false, error: 'Main thumbnail URL exceeds the 1,000-character limit.' };
  }
  const gallery = product.galleryImages ?? [];
  if (gallery.length > MAX_PRODUCT_GALLERY_IMAGES) {
    return {
      valid: false,
      error: `You can attach up to ${MAX_PRODUCT_GALLERY_IMAGES} gallery images per product.`,
    };
  }
  if (gallery.some((img) => !isValidPersistedImageUrl(img.url) || img.url.trim().length > 1000)) {
    return { valid: false, error: 'One or more gallery images have an invalid or overly long URL.' };
  }
  if ((product.specifications ?? []).length > MAX_PRODUCT_SPECIFICATIONS) {
    return { valid: false, error: `Maximum of ${MAX_PRODUCT_SPECIFICATIONS} specifications allowed.` };
  }
  if ((product.variants ?? []).length > MAX_PRODUCT_VARIANTS) {
    return { valid: false, error: `Maximum of ${MAX_PRODUCT_VARIANTS} variants allowed.` };
  }
  if ((product.retailerOffers ?? []).length > MAX_PRODUCT_RETAILER_OFFERS) {
    return { valid: false, error: `Maximum of ${MAX_PRODUCT_RETAILER_OFFERS} additional retailer offers allowed.` };
  }
  const affUrl = product.affiliateUrl.trim();
  if (affUrl.length < 8 || affUrl.length > 1500) {
    return { valid: false, error: 'Primary affiliate URL must be between 8 and 1,500 characters.' };
  }
  if ((product.modelUrl ?? '').trim().length > 1000) {
    return { valid: false, error: '3D model URL cannot exceed 1,000 characters.' };
  }
  return { valid: true };
}

export function formatFirestoreErrorMessage(err: unknown, fallback = 'Failed to save changes.'): string {
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  if (!raw) return fallback;

  let detail = raw;
  let path = '';
  try {
    const parsed = JSON.parse(raw) as { error?: string; path?: string | null };
    if (parsed && typeof parsed.error === 'string') {
      detail = parsed.error;
      path = typeof parsed.path === 'string' ? parsed.path : '';
    }
  } catch {
    // Plain error message
  }

  const lower = detail.toLowerCase();
  if (lower.includes('missing or insufficient permissions') || lower.includes('permission-denied')) {
    return path
      ? `Permission denied for ${path}. Make sure you are signed in with a verified admin account and that every field is valid.`
      : 'Permission denied. Make sure you are signed in with a verified admin account and that every field is valid.';
  }
  if (lower.includes('client is offline') || lower.includes('unavailable')) {
    return 'Database connection unavailable right now. Check your internet connection and try again.';
  }
  if (lower.includes('requires an index') || lower.includes('failed-precondition')) {
    return 'A Firestore query index is missing or building. Wait a moment or deploy firestore.indexes.json.';
  }
  return detail;
}

export function getTimestampMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (typeof ts === 'object') {
    const maybeObj = ts as { toMillis?: () => number; seconds?: number };
    if (typeof maybeObj.toMillis === 'function') return maybeObj.toMillis();
    if (typeof maybeObj.seconds === 'number') return maybeObj.seconds * 1000;
  }
  return 0;
}

export interface ComparisonRow {
  label: string;
  values: string[];
}

export function buildComparisonMatrix(products: Product[]): ComparisonRow[] {
  if (products.length === 0) return [];
  const rows: ComparisonRow[] = [
    {
      label: 'Platform',
      values: products.map((p) => p.platform),
    },
    {
      label: 'Current Price',
      values: products.map((p) => formatINR(p.currentPrice)),
    },
    {
      label: 'Original Price',
      values: products.map((p) =>
        p.originalPrice && p.originalPrice > p.currentPrice
          ? formatINR(p.originalPrice)
          : 'Not listed',
      ),
    },
    {
      label: 'Listed Discount',
      values: products.map((p) => {
        const pct =
          p.discountPercent ??
          calculateDiscountPercent(p.currentPrice, p.originalPrice);
        return pct > 0 ? `${pct}% off` : 'No discount listed';
      }),
    },
    {
      label: 'Rating',
      values: products.map((p) =>
        typeof p.rating === 'number' && p.rating > 0
          ? `${p.rating.toFixed(1)} / 5 (${p.reviewCount ?? 0} reviews)`
          : 'Not rated yet',
      ),
    },
    {
      label: 'Brand',
      values: products.map((p) => p.brand?.trim() || 'Not specified'),
    },
    {
      label: 'Category',
      values: products.map((p) => p.categoryName || p.categorySlug),
    },
    {
      label: 'Available Variants',
      values: products.map((p) => {
        if (!p.variants || p.variants.length === 0) return 'Standard';
        return p.variants
          .map((v) => `${v.name}: ${v.options.join(', ')}`)
          .join(' | ');
      }),
    },
  ];

  const specLabels = new Set<string>();
  for (const p of products) {
    for (const s of p.specifications ?? []) {
      if (s.label.trim()) specLabels.add(s.label.trim());
    }
  }

  for (const label of specLabels) {
    rows.push({
      label,
      values: products.map((p) => {
        const match = (p.specifications ?? []).find(
          (s) => s.label.trim().toLowerCase() === label.toLowerCase(),
        );
        return match?.value?.trim() || 'Not specified';
      }),
    });
  }

  return rows;
}
