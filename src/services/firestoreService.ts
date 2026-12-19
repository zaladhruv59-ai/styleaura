import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  documentId,
  type DocumentData,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  type QueryConstraint,
  type QueryDocumentSnapshot,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
  type WriteBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
} from '../integrations/firebase';
import type {
  AdminActivityLog,
  AffiliateClickEvent,
  AffiliatePartnerConfig,
  Banner,
  CartItem,
  Category,
  Collection,
  DatabaseFailureLog,
  GrievanceCategory,
  GrievanceReport,
  GrievanceStatus,
  IpInfringementReport,
  IpReportStatus,
  IpReportType,
  LegalComplianceSettings,
  LegalPageDoc,
  PolicyChangeLog,
  Product,
  ProductClickEvent,
  Review,
  ShoppingPlatform,
  SystemBackupRecord,
  UserProfile,
  UserStyleCollection,
  WebsiteSettings,
} from '../types';
import { hasAnalyticsConsent } from '../contexts/CookieConsentContext';
import {
  buildDefaultAffiliatePartners,
  buildDefaultLegalPages,
  DEFAULT_LEGAL_SETTINGS,
  generateComplianceReference,
  sanitizeTextInput,
} from '../utils/compliance';
import {
  isValidPersistedImageUrl,
  MAX_PRODUCT_GALLERY_IMAGES,
  MAX_PRODUCT_RETAILER_OFFERS,
  MAX_PRODUCT_SPECIFICATIONS,
  MAX_PRODUCT_VARIANTS,
  sortProductsNewestFirst,
  validateProductPayloadForSave,
} from '../utils/catalog';
import {
  chunkOperations,
  clampPageSize,
  FIRESTORE_SAFE_BATCH_LIMIT,
  slicePaginatedDocs,
} from '../utils/firestorePagination';
import {
  DEFAULT_WEBSITE_SETTINGS,
  SEED_BANNERS,
  SEED_CATEGORIES,
  SEED_COLLECTIONS,
  SEED_PRODUCTS,
} from './seedData';

const DB_DIAGNOSTICS_KEY = 'styleaura_db_diagnostics_v1';

export type FirestoreCursor = QueryDocumentSnapshot<DocumentData> | null;

export interface PaginatedResult<T> {
  items: T[];
  nextCursor: FirestoreCursor;
  hasMore: boolean;
}

export interface AdminDashboardOverview {
  stats: {
    totalProducts: number;
    publishedProducts: number;
    draftProducts: number;
    totalCategories: number;
    totalUsers: number;
    productClicks: number;
    affiliateClicks: number;
  };
  topProducts: Product[];
  recentLogs: AdminActivityLog[];
}

export function recordDatabaseFailure(operation: string, path: string, err: unknown): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const message = err instanceof Error ? err.message : String(err);
    const entry: DatabaseFailureLog = {
      id: `dberr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      operation,
      path,
      message: message.slice(0, 400),
      createdAt: new Date().toISOString(),
    };
    const raw = localStorage.getItem(DB_DIAGNOSTICS_KEY);
    const existing = raw ? (JSON.parse(raw) as DatabaseFailureLog[]) : [];
    localStorage.setItem(DB_DIAGNOSTICS_KEY, JSON.stringify([entry, ...existing].slice(0, 30)));
  } catch {
    // Ignore storage errors
  }
}

export function getDatabaseFailureLogs(): DatabaseFailureLog[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(DB_DIAGNOSTICS_KEY);
    return raw ? (JSON.parse(raw) as DatabaseFailureLog[]) : [];
  } catch {
    return [];
  }
}

export function clearDatabaseFailureLogs(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(DB_DIAGNOSTICS_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function isMissingIndexError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = 'code' in err ? String((err as { code?: unknown }).code) : '';
  const message = 'message' in err ? String((err as { message?: unknown }).message) : '';
  return code === 'failed-precondition' || message.toLowerCase().includes('requires an index');
}

async function getDocsWithIndexFallback(
  path: string,
  primaryConstraints: QueryConstraint[],
  fallbackConstraints: QueryConstraint[],
) {
  try {
    return await getDocs(query(collection(db, path), ...primaryConstraints));
  } catch (err) {
    if (isMissingIndexError(err)) {
      return getDocs(query(collection(db, path), ...fallbackConstraints));
    }
    throw err;
  }
}

function appendAdminActivityToBatch(
  batch: WriteBatch,
  action: string,
  entityType: string,
  entityId: string,
  summary: string,
): void {
  const user = auth.currentUser;
  if (!user) return;
  const id = makeId('log');
  batch.set(doc(db, 'admin_activity_logs', id), {
    actorUid: user.uid,
    actorEmail: user.email || 'admin@styleaura.local',
    action,
    entityType,
    entityId,
    summary: sanitizeTextInput(summary, 400),
    createdAt: serverTimestamp(),
  });
}

async function runPaginatedQuery<T>(
  path: string,
  pageSize: number,
  cursor: FirestoreCursor,
  primaryOrderConstraints: QueryConstraint[],
  fallbackOrderConstraints: QueryConstraint[],
  mapDoc: (snap: QueryDocumentSnapshot<DocumentData>) => T,
  extraWhereConstraints: QueryConstraint[] = [],
): Promise<PaginatedResult<T>> {
  const safeSize = clampPageSize(pageSize, 1, 100);
  const cursorConstraints = cursor ? [startAfter(cursor)] : [];
  const snap = await getDocsWithIndexFallback(
    path,
    [...extraWhereConstraints, ...primaryOrderConstraints, ...cursorConstraints, limit(safeSize + 1)],
    [...extraWhereConstraints, ...fallbackOrderConstraints, ...cursorConstraints, limit(safeSize + 1)],
  );
  const sliced = slicePaginatedDocs(snap.docs, safeSize);
  return {
    items: sliced.items.map(mapDoc),
    nextCursor: sliced.hasMore ? sliced.lastItem : null,
    hasMore: sliced.hasMore,
  };
}

// ==========================================
// PUBLIC CATALOG READS (WITH SEED FALLBACK IF DB EMPTY)
// ==========================================

export async function fetchPublishedProducts(includeDrafts = false): Promise<Product[]> {
  const path = 'products';
  try {
    const primary = includeDrafts
      ? [orderBy('updatedAt', 'desc'), orderBy(documentId(), 'desc'), limit(200)]
      : [where('status', '==', 'published'), orderBy('updatedAt', 'desc'), orderBy(documentId(), 'desc'), limit(200)];
    const fallback = includeDrafts
      ? [limit(200)]
      : [where('status', '==', 'published'), limit(200)];

    const snap = await getDocsWithIndexFallback(path, primary, fallback);
    if (snap.empty && !includeDrafts) {
      return SEED_PRODUCTS;
    }
    const mapped = snap.docs.map((d) => ({ ...(d.data() as Product), id: d.id }));
    return sortProductsNewestFirst(mapped);
  } catch (error) {
    recordDatabaseFailure('LIST', path, error);
    if (includeDrafts) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
    return SEED_PRODUCTS;
  }
}

export async function fetchPublishedProductsPage(
  pageSize = 24,
  cursor: FirestoreCursor = null,
): Promise<PaginatedResult<Product>> {
  const path = 'products';
  try {
    return await runPaginatedQuery(
      path,
      pageSize,
      cursor,
      [orderBy('updatedAt', 'desc'), orderBy(documentId(), 'desc')],
      [orderBy('updatedAt', 'desc')],
      (d) => ({ ...(d.data() as Product), id: d.id }),
      [where('status', '==', 'published')],
    );
  } catch (error) {
    recordDatabaseFailure('LIST', path, error);
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAdminProductsPage(
  pageSize = 25,
  cursor: FirestoreCursor = null,
): Promise<PaginatedResult<Product>> {
  const path = 'products';
  try {
    return await runPaginatedQuery(
      path,
      pageSize,
      cursor,
      [orderBy('updatedAt', 'desc'), orderBy(documentId(), 'desc')],
      [orderBy('updatedAt', 'desc')],
      (d) => ({ ...(d.data() as Product), id: d.id }),
    );
  } catch (error) {
    recordDatabaseFailure('LIST', path, error);
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAdminProducts(maxDocs = 250): Promise<Product[]> {
  const path = 'products';
  try {
    const snap = await getDocsWithIndexFallback(
      path,
      [orderBy('updatedAt', 'desc'), orderBy(documentId(), 'desc'), limit(maxDocs)],
      [limit(maxDocs)],
    );
    return sortProductsNewestFirst(snap.docs.map((d) => ({ ...(d.data() as Product), id: d.id })));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchProductById(productId: string): Promise<Product | null> {
  const path = `products/${productId}`;
  try {
    const snap = await getDoc(doc(db, 'products', productId));
    if (!snap.exists()) {
      return null;
    }
    return { ...(snap.data() as Product), id: snap.id };
  } catch (error) {
    recordDatabaseFailure('GET', path, error);
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchProductBySlug(slug: string, isAdmin = false): Promise<Product | null> {
  const path = 'products';
  try {
    const q = isAdmin
      ? query(collection(db, path), where('slug', '==', slug), limit(1))
      : query(
          collection(db, path),
          where('slug', '==', slug),
          where('status', '==', 'published'),
          limit(1),
        );
    const snap = await getDocs(q);
    if (!snap.empty) {
      const d = snap.docs[0];
      return { ...(d.data() as Product), id: d.id };
    }
    return SEED_PRODUCTS.find((p) => p.slug === slug) ?? null;
  } catch {
    return SEED_PRODUCTS.find((p) => p.slug === slug) ?? null;
  }
}

export async function fetchCategories(includeHidden = false): Promise<Category[]> {
  const path = 'categories';
  try {
    const primary = includeHidden
      ? [orderBy('sortOrder', 'asc'), limit(100)]
      : [where('isVisible', '==', true), orderBy('sortOrder', 'asc'), limit(100)];
    const fallback = includeHidden
      ? [orderBy('sortOrder', 'asc'), limit(100)]
      : [where('isVisible', '==', true), limit(100)];

    const snap = await getDocsWithIndexFallback(path, primary, fallback);
    if (snap.empty && !includeHidden) {
      return SEED_CATEGORIES;
    }
    const items = snap.docs.map((d) => ({ ...(d.data() as Category), id: d.id }));
    return items.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  } catch (error) {
    if (includeHidden) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
    return SEED_CATEGORIES;
  }
}

function normalizeCollection(col: Collection): Collection {
  if (col.description === 'Most-explored 3D showroom releases across electronics, footwear, and horology.') {
    return {
      ...col,
      description: 'Most-explored editorial releases across electronics, footwear, and horology.',
    };
  }
  return col;
}

function normalizeBanner(ban: Banner): Banner {
  if (ban.id === 'banner-aether-audio' && ban.title === 'Spatial Studio Series 2026') {
    return {
      ...ban,
      title: SEED_BANNERS[0].title,
      subtitle: SEED_BANNERS[0].subtitle,
      description: SEED_BANNERS[0].description,
      ctaLabel: SEED_BANNERS[0].ctaLabel,
    };
  }
  return ban;
}

function normalizeWebsiteSettings(data: WebsiteSettings): WebsiteSettings {
  const isLegacyName =
    !data.siteName ||
    data.siteName.toUpperCase() === 'AETHERIA';
  const isLegacyEmail =
    !data.contactEmail ||
    data.contactEmail.includes('aetheria-universe.example');
  const isLegacyHeroTitle =
    data.heroTitle === 'Discover curated objects in an interactive 3D showroom.';
  const isLegacyHeroSub =
    typeof data.heroSubtitle === 'string' &&
    (data.heroSubtitle.includes('inside bespoke spatial environments') ||
      data.heroSubtitle.includes('from Meesho, Amazon, and Flipkart'));
  const isLegacySeo =
    data.seoTitle === 'AETHERIA — 3D Shopping Universe' ||
    data.seoTitle === 'AETHERIA — Editorial Shopping Discovery';
  const isLegacyFooter =
    !data.footerText ||
    data.footerText.includes('AETHERIA');
  const isLegacyDisclosure =
    typeof data.affiliateDisclosure === 'string' &&
    (data.affiliateDisclosure.includes('independent 3D product discovery platform') ||
      data.affiliateDisclosure.includes('Aetheria is an independent'));

  return {
    ...data,
    siteName: isLegacyName ? DEFAULT_WEBSITE_SETTINGS.siteName : data.siteName,
    tagline:
      data.tagline === 'Futuristic 3D Affiliate Shopping Universe'
        ? DEFAULT_WEBSITE_SETTINGS.tagline
        : data.tagline,
    contactEmail: isLegacyEmail ? DEFAULT_WEBSITE_SETTINGS.contactEmail : data.contactEmail,
    heroTitle: isLegacyHeroTitle ? DEFAULT_WEBSITE_SETTINGS.heroTitle : data.heroTitle,
    heroSubtitle: isLegacyHeroSub ? DEFAULT_WEBSITE_SETTINGS.heroSubtitle : data.heroSubtitle,
    seoTitle: isLegacySeo ? DEFAULT_WEBSITE_SETTINGS.seoTitle : data.seoTitle,
    footerText: isLegacyFooter ? DEFAULT_WEBSITE_SETTINGS.footerText : data.footerText,
    affiliateDisclosure: isLegacyDisclosure
      ? DEFAULT_WEBSITE_SETTINGS.affiliateDisclosure
      : data.affiliateDisclosure,
  };
}

export async function fetchCollections(includeHidden = false): Promise<Collection[]> {
  const path = 'collections';
  try {
    const primary = includeHidden
      ? [orderBy('sortOrder', 'asc'), limit(100)]
      : [where('isVisible', '==', true), orderBy('sortOrder', 'asc'), limit(100)];
    const fallback = includeHidden
      ? [limit(100)]
      : [where('isVisible', '==', true), limit(100)];

    const snap = await getDocsWithIndexFallback(path, primary, fallback);
    if (snap.empty && !includeHidden) {
      return SEED_COLLECTIONS;
    }
    const items = snap.docs.map((d) => normalizeCollection({ ...(d.data() as Collection), id: d.id }));
    return items.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  } catch (error) {
    if (includeHidden) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
    return SEED_COLLECTIONS;
  }
}

export async function fetchBanners(includeInactive = false): Promise<Banner[]> {
  const path = 'banners';
  try {
    const primary = includeInactive
      ? [orderBy('sortOrder', 'asc'), limit(50)]
      : [where('isActive', '==', true), orderBy('sortOrder', 'asc'), limit(50)];
    const fallback = includeInactive
      ? [limit(50)]
      : [where('isActive', '==', true), limit(50)];

    const snap = await getDocsWithIndexFallback(path, primary, fallback);
    if (snap.empty && !includeInactive) {
      return SEED_BANNERS;
    }
    const items = snap.docs.map((d) => normalizeBanner({ ...(d.data() as Banner), id: d.id }));
    return items.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  } catch (error) {
    if (includeInactive) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
    return SEED_BANNERS;
  }
}

export async function fetchWebsiteSettings(): Promise<WebsiteSettings> {
  try {
    const snap = await getDoc(doc(db, 'website_settings', 'main'));
    if (snap.exists()) {
      return normalizeWebsiteSettings(snap.data() as WebsiteSettings);
    }
    return DEFAULT_WEBSITE_SETTINGS;
  } catch {
    return DEFAULT_WEBSITE_SETTINGS;
  }
}

// ==========================================
// ADMIN DASHBOARD AGGREGATION & SEEDING
// ==========================================

export async function fetchAdminDashboardOverview(): Promise<AdminDashboardOverview> {
  try {
    const [
      totalProductsSnap,
      publishedSnap,
      draftSnap,
      categoriesSnap,
      usersSnap,
      productClicksSnap,
      affiliateClicksSnap,
      topProductsSnap,
      recentLogsSnap,
    ] = await Promise.all([
      getCountFromServer(collection(db, 'products')),
      getCountFromServer(query(collection(db, 'products'), where('status', '==', 'published'))),
      getCountFromServer(query(collection(db, 'products'), where('status', '==', 'draft'))),
      getCountFromServer(collection(db, 'categories')),
      getCountFromServer(collection(db, 'profiles')).catch(() => null),
      getCountFromServer(collection(db, 'product_clicks')).catch(() => null),
      getCountFromServer(collection(db, 'affiliate_clicks')).catch(() => null),
      getDocsWithIndexFallback(
        'products',
        [orderBy('affiliateClickCount', 'desc'), orderBy('clickCount', 'desc'), orderBy(documentId(), 'desc'), limit(5)],
        [orderBy('updatedAt', 'desc'), limit(5)],
      ),
      getDocsWithIndexFallback(
        'admin_activity_logs',
        [orderBy('createdAt', 'desc'), orderBy(documentId(), 'desc'), limit(6)],
        [orderBy('createdAt', 'desc'), limit(6)],
      ).catch(() => null),
    ]);

    return {
      stats: {
        totalProducts: totalProductsSnap.data().count,
        publishedProducts: publishedSnap.data().count,
        draftProducts: draftSnap.data().count,
        totalCategories: categoriesSnap.data().count,
        totalUsers: usersSnap ? usersSnap.data().count : 0,
        productClicks: productClicksSnap ? productClicksSnap.data().count : 0,
        affiliateClicks: affiliateClicksSnap ? affiliateClicksSnap.data().count : 0,
      },
      topProducts: topProductsSnap.docs.map((d) => ({ ...(d.data() as Product), id: d.id })),
      recentLogs: recentLogsSnap
        ? recentLogsSnap.docs.map((d) => ({ ...(d.data() as AdminActivityLog), id: d.id }))
        : [],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admin-dashboard');
  }
}

export async function seedInitialCatalogIfEmpty(): Promise<boolean> {
  try {
    const [existingCats, existingProds, existingCols, existingBanners, settingsSnap] =
      await Promise.all([
        getDocs(query(collection(db, 'categories'), limit(1))),
        getDocs(query(collection(db, 'products'), limit(1))),
        getDocs(query(collection(db, 'collections'), limit(1))),
        getDocs(query(collection(db, 'banners'), limit(1))),
        getDoc(doc(db, 'website_settings', 'main')),
      ]);

    if (!existingCats.empty && !existingProds.empty) {
      return false;
    }

    const batch = writeBatch(db);
    if (existingCats.empty) {
      for (const cat of SEED_CATEGORIES) {
        batch.set(doc(db, 'categories', cat.id), {
          ...cat,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    if (existingProds.empty) {
      for (const prod of SEED_PRODUCTS) {
        batch.set(doc(db, 'products', prod.id), {
          ...prod,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    if (existingCols.empty) {
      for (const col of SEED_COLLECTIONS) {
        batch.set(doc(db, 'collections', col.id), {
          ...col,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    if (existingBanners.empty) {
      for (const ban of SEED_BANNERS) {
        batch.set(doc(db, 'banners', ban.id), {
          ...ban,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    if (!settingsSnap.exists()) {
      batch.set(doc(db, 'website_settings', 'main'), {
        ...DEFAULT_WEBSITE_SETTINGS,
        updatedAt: serverTimestamp(),
      });
    }
    appendAdminActivityToBatch(
      batch,
      'SEED',
      'catalog',
      'all',
      'Initialized starter catalog in Firestore',
    );
    await batch.commit();
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'catalog-seed');
  }
}

export async function logAdminActivity(
  action: string,
  entityType: string,
  entityId: string,
  summary: string,
): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const id = makeId('log');
  const path = `admin_activity_logs/${id}`;
  try {
    await setDoc(doc(db, 'admin_activity_logs', id), {
      actorUid: user.uid,
      actorEmail: user.email || 'admin@styleaura.local',
      action,
      entityType,
      entityId,
      summary: sanitizeTextInput(summary, 400),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveProduct(
  product: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string,
): Promise<string> {
  if (!isValidPersistedImageUrl(product.mainImageUrl)) {
    throw new Error('A valid uploaded main product photograph URL is required before saving.');
  }
  const cleanGallery = (product.galleryImages || [])
    .filter((img) => img && isValidPersistedImageUrl(img.url))
    .slice(0, MAX_PRODUCT_GALLERY_IMAGES)
    .map((img) => ({
      url: img.url.trim(),
      thumbnailUrl:
        img.thumbnailUrl && isValidPersistedImageUrl(img.thumbnailUrl)
          ? img.thumbnailUrl.trim()
          : img.url.trim(),
      alt: sanitizeTextInput(img.alt || product.name, 160),
    }));
  const cleanSpecs = (product.specifications || [])
    .filter((s) => s && s.label.trim() && s.value.trim())
    .slice(0, MAX_PRODUCT_SPECIFICATIONS)
    .map((s) => ({
      label: sanitizeTextInput(s.label, 120),
      value: sanitizeTextInput(s.value, 300),
    }));
  const cleanVariants = (product.variants || [])
    .filter((v) => v && v.name.trim() && Array.isArray(v.options) && v.options.length > 0)
    .slice(0, MAX_PRODUCT_VARIANTS)
    .map((v) => ({
      name: sanitizeTextInput(v.name, 80),
      options: v.options.map((o) => sanitizeTextInput(o, 60)).filter(Boolean).slice(0, 20),
    }))
    .filter((v) => v.options.length > 0);
  const sanitizedOffers = (product.retailerOffers || [])
    .filter(
      (o) =>
        o &&
        (o.platform === 'Amazon' || o.platform === 'Flipkart' || o.platform === 'Meesho') &&
        typeof o.affiliateUrl === 'string' &&
        o.affiliateUrl.trim().length >= 8 &&
        o.affiliateUrl.trim().length <= 1500 &&
        typeof o.currentPrice === 'number' &&
        Number.isFinite(o.currentPrice) &&
        o.currentPrice >= 0,
    )
    .slice(0, MAX_PRODUCT_RETAILER_OFFERS)
    .map((o) => ({
      platform: o.platform,
      affiliateUrl: o.affiliateUrl.trim(),
      currentPrice: Number(o.currentPrice),
      ...(typeof o.originalPrice === 'number' && Number.isFinite(o.originalPrice) && o.originalPrice > 0
        ? { originalPrice: Number(o.originalPrice) }
        : {}),
      ...(o.note ? { note: sanitizeTextInput(o.note, 120) } : {}),
    }));

  const payloadCheck = validateProductPayloadForSave({
    name: product.name,
    slug: product.slug,
    description: product.description,
    categoryId: product.categoryId,
    categorySlug: product.categorySlug,
    categoryName: product.categoryName,
    subcategory: product.subcategory,
    brand: product.brand,
    currentPrice: Number(product.currentPrice),
    originalPrice:
      typeof product.originalPrice === 'number' && product.originalPrice > 0
        ? product.originalPrice
        : undefined,
    rating:
      typeof product.rating === 'number' && product.rating > 0
        ? product.rating
        : undefined,
    reviewCount:
      typeof product.reviewCount === 'number' && product.reviewCount >= 0
        ? product.reviewCount
        : undefined,
    mainImageUrl: product.mainImageUrl.trim(),
    mainThumbnailUrl: (product.mainThumbnailUrl || product.mainImageUrl).trim(),
    galleryImages: cleanGallery,
    specifications: cleanSpecs,
    variants: cleanVariants,
    affiliateUrl: product.affiliateUrl.trim(),
    retailerOffers: sanitizedOffers,
    modelUrl: (product.modelUrl || '').trim(),
  });
  if (!payloadCheck.valid) {
    throw new Error(payloadCheck.error || 'Product details are invalid.');
  }

  const id = existingId || makeId('prod');
  const path = `products/${id}`;
  try {
    const basePayload: Record<string, unknown> = {
      id,
      name: product.name.trim(),
      slug: product.slug.trim(),
      description: product.description.trim(),
      categoryId: product.categoryId,
      categorySlug: product.categorySlug.trim(),
      categoryName: (product.categoryName || '').trim().slice(0, 120),
      subcategory: (product.subcategory || '').trim().slice(0, 120),
      brand: (product.brand || '').trim().slice(0, 120),
      platform: product.platform,
      currentPrice: Number(product.currentPrice),
      mainImageUrl: product.mainImageUrl.trim(),
      mainThumbnailUrl: (product.mainThumbnailUrl || product.mainImageUrl).trim(),
      galleryImages: cleanGallery,
      specifications: cleanSpecs,
      variants: cleanVariants,
      affiliateUrl: product.affiliateUrl.trim(),
      retailerOffers: sanitizedOffers,
      lastPriceVerifiedAt:
        (product.lastPriceVerifiedAt || '').trim().slice(0, 40) ||
        new Date().toISOString().slice(0, 10),
      status: product.status,
      isFeatured: Boolean(product.isFeatured),
      isTrending: Boolean(product.isTrending),
      modelShape: (product.modelShape || 'device').trim().slice(0, 40),
      modelUrl: (product.modelUrl || '').trim(),
      updatedAt: serverTimestamp(),
    };

    const batch = writeBatch(db);
    if (existingId) {
      if (typeof product.clickCount === 'number' && product.clickCount >= 0) {
        basePayload.clickCount = product.clickCount;
      }
      if (typeof product.affiliateClickCount === 'number' && product.affiliateClickCount >= 0) {
        basePayload.affiliateClickCount = product.affiliateClickCount;
      }
      basePayload.originalPrice =
        typeof product.originalPrice === 'number' && product.originalPrice > 0
          ? product.originalPrice
          : deleteField();
      basePayload.discountPercent =
        typeof product.discountPercent === 'number' && product.discountPercent >= 0
          ? product.discountPercent
          : deleteField();
      basePayload.rating =
        typeof product.rating === 'number' && product.rating > 0
          ? product.rating
          : deleteField();
      basePayload.reviewCount =
        typeof product.reviewCount === 'number' && product.reviewCount >= 0
          ? product.reviewCount
          : deleteField();

      batch.update(doc(db, 'products', existingId), basePayload);
      appendAdminActivityToBatch(
        batch,
        'UPDATE',
        'product',
        existingId,
        `Updated product "${product.name}"`,
      );
    } else {
      basePayload.clickCount = product.clickCount ?? 0;
      basePayload.affiliateClickCount = product.affiliateClickCount ?? 0;
      if (typeof product.originalPrice === 'number' && product.originalPrice > 0) {
        basePayload.originalPrice = product.originalPrice;
      }
      if (typeof product.discountPercent === 'number' && product.discountPercent >= 0) {
        basePayload.discountPercent = product.discountPercent;
      }
      if (typeof product.rating === 'number' && product.rating > 0) {
        basePayload.rating = product.rating;
      }
      if (typeof product.reviewCount === 'number' && product.reviewCount >= 0) {
        basePayload.reviewCount = product.reviewCount;
      }
      basePayload.createdAt = serverTimestamp();

      batch.set(doc(db, 'products', id), basePayload);
      appendAdminActivityToBatch(
        batch,
        'CREATE',
        'product',
        id,
        `Created product "${product.name}"`,
      );
    }
    await batch.commit();
    return id;
  } catch (error) {
    recordDatabaseFailure('WRITE', path, error);
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateProductStatus(
  productId: string,
  productName: string,
  nextStatus: 'published' | 'draft',
): Promise<void> {
  const path = `products/${productId}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'products', productId), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    appendAdminActivityToBatch(
      batch,
      'UPDATE_STATUS',
      'product',
      productId,
      `Set product "${productName}" status to ${nextStatus}`,
    );
    await batch.commit();
  } catch (error) {
    recordDatabaseFailure('UPDATE', path, error);
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function batchUpdateProducts(
  items: Product[],
  summary: string,
): Promise<number> {
  if (items.length === 0) return 0;
  const path = 'products';
  try {
    const chunks = chunkOperations(items, FIRESTORE_SAFE_BATCH_LIMIT);
    for (let c = 0; c < chunks.length; c++) {
      const batch = writeBatch(db);
      for (const prod of chunks[c]) {
        const cleanOffers = (prod.retailerOffers || []).slice(0, 6);
        const payload: Record<string, unknown> = {
          affiliateUrl: prod.affiliateUrl.trim(),
          retailerOffers: cleanOffers,
          lastPriceVerifiedAt:
            prod.lastPriceVerifiedAt || new Date().toISOString().slice(0, 10),
          updatedAt: serverTimestamp(),
        };
        if (typeof prod.currentPrice === 'number') {
          payload.currentPrice = Number(prod.currentPrice);
        }
        batch.update(doc(db, 'products', prod.id), payload);
      }
      if (c === chunks.length - 1) {
        appendAdminActivityToBatch(batch, 'BULK_UPDATE', 'product', 'batch', summary);
      }
      await batch.commit();
    }
    return items.length;
  } catch (error) {
    recordDatabaseFailure('BULK_WRITE', path, error);
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteProductById(productId: string, productName: string): Promise<void> {
  const path = `products/${productId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'products', productId));
    appendAdminActivityToBatch(
      batch,
      'DELETE',
      'product',
      productId,
      `Deleted product "${productName}"`,
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCategory(
  category: Omit<Category, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string,
): Promise<string> {
  const id = existingId || makeId('cat');
  const path = `categories/${id}`;
  try {
    const payload: Record<string, unknown> = {
      id,
      name: category.name.trim(),
      slug: category.slug.trim(),
      description: (category.description || '').trim(),
      imageUrl: category.imageUrl || '',
      thumbnailUrl: category.thumbnailUrl || category.imageUrl || '',
      environmentPreset: category.environmentPreset,
      accentColor: category.accentColor || '#3B82F6',
      isVisible: Boolean(category.isVisible),
      sortOrder: Number(category.sortOrder ?? 1),
      updatedAt: serverTimestamp(),
    };
    const batch = writeBatch(db);
    if (existingId) {
      batch.update(doc(db, 'categories', existingId), payload);
      appendAdminActivityToBatch(
        batch,
        'UPDATE',
        'category',
        existingId,
        `Updated category "${category.name}"`,
      );
    } else {
      payload.createdAt = serverTimestamp();
      batch.set(doc(db, 'categories', id), payload);
      appendAdminActivityToBatch(
        batch,
        'CREATE',
        'category',
        id,
        `Created category "${category.name}"`,
      );
    }
    await batch.commit();
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCategoryById(categoryId: string, name: string): Promise<void> {
  const path = `categories/${categoryId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'categories', categoryId));
    appendAdminActivityToBatch(
      batch,
      'DELETE',
      'category',
      categoryId,
      `Deleted category "${name}"`,
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCollection(
  colData: Omit<Collection, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string,
): Promise<string> {
  const id = existingId || makeId('col');
  const path = `collections/${id}`;
  try {
    const payload: Record<string, unknown> = {
      id,
      name: colData.name.trim(),
      slug: colData.slug.trim(),
      description: (colData.description || '').trim(),
      imageUrl: colData.imageUrl || '',
      productIds: colData.productIds || [],
      isVisible: Boolean(colData.isVisible),
      sortOrder: Number(colData.sortOrder ?? 1),
      updatedAt: serverTimestamp(),
    };
    const batch = writeBatch(db);
    if (existingId) {
      batch.update(doc(db, 'collections', existingId), payload);
      appendAdminActivityToBatch(
        batch,
        'UPDATE',
        'collection',
        existingId,
        `Updated collection "${colData.name}"`,
      );
    } else {
      payload.createdAt = serverTimestamp();
      batch.set(doc(db, 'collections', id), payload);
      appendAdminActivityToBatch(
        batch,
        'CREATE',
        'collection',
        id,
        `Created collection "${colData.name}"`,
      );
    }
    await batch.commit();
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCollectionById(collectionId: string, name: string): Promise<void> {
  const path = `collections/${collectionId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'collections', collectionId));
    appendAdminActivityToBatch(
      batch,
      'DELETE',
      'collection',
      collectionId,
      `Deleted collection "${name}"`,
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveBanner(
  banner: Omit<Banner, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string,
): Promise<string> {
  const id = existingId || makeId('banner');
  const path = `banners/${id}`;
  try {
    const payload: Record<string, unknown> = {
      id,
      title: banner.title.trim(),
      subtitle: (banner.subtitle || '').trim(),
      description: (banner.description || '').trim(),
      imageUrl: banner.imageUrl,
      destinationUrl: banner.destinationUrl.trim(),
      ctaLabel: (banner.ctaLabel || 'Explore').trim(),
      isActive: Boolean(banner.isActive),
      sortOrder: Number(banner.sortOrder ?? 1),
      updatedAt: serverTimestamp(),
    };
    const batch = writeBatch(db);
    if (existingId) {
      batch.update(doc(db, 'banners', existingId), payload);
      appendAdminActivityToBatch(
        batch,
        'UPDATE',
        'banner',
        existingId,
        `Updated banner "${banner.title}"`,
      );
    } else {
      payload.createdAt = serverTimestamp();
      batch.set(doc(db, 'banners', id), payload);
      appendAdminActivityToBatch(
        batch,
        'CREATE',
        'banner',
        id,
        `Created banner "${banner.title}"`,
      );
    }
    await batch.commit();
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteBannerById(bannerId: string, title: string): Promise<void> {
  const path = `banners/${bannerId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'banners', bannerId));
    appendAdminActivityToBatch(
      batch,
      'DELETE',
      'banner',
      bannerId,
      `Deleted banner "${title}"`,
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveWebsiteSettings(settings: WebsiteSettings): Promise<void> {
  const path = 'website_settings/main';
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'website_settings', 'main'), {
      siteName: settings.siteName.trim(),
      tagline: (settings.tagline || '').trim(),
      logoUrl: settings.logoUrl || '',
      faviconUrl: settings.faviconUrl || '',
      heroTitle: settings.heroTitle.trim(),
      heroSubtitle: (settings.heroSubtitle || '').trim(),
      contactEmail: (settings.contactEmail || '').trim(),
      seoTitle: (settings.seoTitle || '').trim(),
      seoDescription: (settings.seoDescription || '').trim(),
      footerText: (settings.footerText || '').trim(),
      affiliateDisclosure: settings.affiliateDisclosure.trim(),
      updatedAt: serverTimestamp(),
    });
    appendAdminActivityToBatch(batch, 'UPDATE', 'settings', 'main', 'Updated website settings');
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ==========================================
// USER PROFILES, WISHLISTS, CARTS, REVIEWS
// ==========================================

export async function fetchProfilesPage(
  pageSize = 25,
  cursor: FirestoreCursor = null,
): Promise<PaginatedResult<UserProfile>> {
  const path = 'profiles';
  try {
    return await runPaginatedQuery(
      path,
      pageSize,
      cursor,
      [orderBy('createdAt', 'desc'), orderBy(documentId(), 'desc')],
      [orderBy('createdAt', 'desc')],
      (d) => d.data() as UserProfile,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllProfiles(): Promise<UserProfile[]> {
  const res = await fetchProfilesPage(100, null);
  return res.items;
}

export async function toggleUserBlocked(
  uid: string,
  nextBlocked: boolean,
  email: string,
): Promise<void> {
  const path = `profiles/${uid}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'profiles', uid), {
      isBlocked: nextBlocked,
      updatedAt: serverTimestamp(),
    });
    appendAdminActivityToBatch(
      batch,
      nextBlocked ? 'BLOCK_USER' : 'UNBLOCK_USER',
      'profile',
      uid,
      `${nextBlocked ? 'Blocked' : 'Unblocked'} user ${email}`,
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchUserWishlist(uid: string): Promise<string[]> {
  const path = `wishlists/${uid}/items`;
  try {
    const snap = await getDocs(query(collection(db, 'wishlists', uid, 'items'), limit(100)));
    return snap.docs.map((d) => d.id);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addToUserWishlist(uid: string, productId: string): Promise<void> {
  const path = `wishlists/${uid}/items/${productId}`;
  try {
    await setDoc(doc(db, 'wishlists', uid, 'items', productId), {
      userId: uid,
      productId,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeFromUserWishlist(uid: string, productId: string): Promise<void> {
  const path = `wishlists/${uid}/items/${productId}`;
  try {
    await deleteDoc(doc(db, 'wishlists', uid, 'items', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchUserCart(uid: string): Promise<CartItem[]> {
  const path = `carts/${uid}/items`;
  try {
    const snap = await getDocs(query(collection(db, 'carts', uid, 'items'), limit(100)));
    return snap.docs.map((d) => ({ ...(d.data() as CartItem), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertUserCartItem(
  uid: string,
  productId: string,
  variantLabel: string,
  quantity: number,
  existingId?: string,
): Promise<string> {
  const id = existingId || productId;
  const path = `carts/${uid}/items/${id}`;
  try {
    if (existingId) {
      await updateDoc(doc(db, 'carts', uid, 'items', id), {
        quantity,
        variantLabel,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'carts', uid, 'items', id), {
        userId: uid,
        productId,
        variantLabel,
        quantity,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeUserCartItem(uid: string, itemId: string): Promise<void> {
  const path = `carts/${uid}/items/${itemId}`;
  try {
    await deleteDoc(doc(db, 'carts', uid, 'items', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchProductReviewsPage(
  productId: string,
  pageSize = 10,
  cursor: FirestoreCursor = null,
): Promise<PaginatedResult<Review>> {
  const path = 'reviews';
  try {
    return await runPaginatedQuery(
      path,
      pageSize,
      cursor,
      [orderBy('createdAt', 'desc'), orderBy(documentId(), 'desc')],
      [orderBy('createdAt', 'desc')],
      (d) => ({ ...(d.data() as Review), id: d.id }),
      [where('productId', '==', productId)],
    );
  } catch {
    return { items: [], nextCursor: null, hasMore: false };
  }
}

export async function fetchProductReviews(productId: string): Promise<Review[]> {
  const page = await fetchProductReviewsPage(productId, 10, null);
  return page.items;
}

export async function submitProductReview(
  productId: string,
  rating: number,
  comment: string,
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required to submit a review.');
  const id = makeId('rev');
  const path = `reviews/${id}`;
  try {
    await setDoc(doc(db, 'reviews', id), {
      productId,
      userId: user.uid,
      userName: user.displayName || user.email?.split('@')[0] || 'StyleAura Member',
      rating,
      comment: comment.trim(),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// ==========================================
// CLICK TRACKING, AUDIT LOGS & ADMIN ANALYTICS
// ==========================================

export async function recordProductClick(
  product: Product,
  consentRequired = true,
): Promise<void> {
  if (consentRequired && !hasAnalyticsConsent()) return;
  const id = makeId('pclk');
  try {
    await setDoc(doc(db, 'product_clicks', id), {
      productId: product.id,
      categorySlug: product.categorySlug,
      platform: product.platform,
      userId: auth.currentUser?.uid || '',
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking telemetry
  }
}

export async function recordAffiliateClick(
  product: Product,
  campaign = 'storefront',
  consentRequired = true,
): Promise<void> {
  if (consentRequired && !hasAnalyticsConsent()) return;
  const id = makeId('aclk');
  try {
    await setDoc(doc(db, 'affiliate_clicks', id), {
      productId: product.id,
      platform: product.platform,
      affiliateUrl: product.affiliateUrl,
      campaign,
      userId: auth.currentUser?.uid || '',
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking telemetry
  }
}

export async function fetchAdminActivityLogsPage(
  pageSize = 25,
  cursor: FirestoreCursor = null,
): Promise<PaginatedResult<AdminActivityLog>> {
  const path = 'admin_activity_logs';
  try {
    return await runPaginatedQuery(
      path,
      pageSize,
      cursor,
      [orderBy('createdAt', 'desc'), orderBy(documentId(), 'desc')],
      [orderBy('createdAt', 'desc')],
      (d) => ({ ...(d.data() as AdminActivityLog), id: d.id }),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchClickAnalyticsData(maxEvents = 250): Promise<{
  productClicks: ProductClickEvent[];
  affiliateClicks: AffiliateClickEvent[];
}> {
  const bounded = clampPageSize(maxEvents, 10, 500);
  try {
    const [pSnap, aSnap] = await Promise.all([
      getDocsWithIndexFallback(
        'product_clicks',
        [orderBy('createdAt', 'desc'), orderBy(documentId(), 'desc'), limit(bounded)],
        [orderBy('createdAt', 'desc'), limit(bounded)],
      ),
      getDocsWithIndexFallback(
        'affiliate_clicks',
        [orderBy('createdAt', 'desc'), orderBy(documentId(), 'desc'), limit(bounded)],
        [orderBy('createdAt', 'desc'), limit(bounded)],
      ),
    ]);
    return {
      productClicks: pSnap.docs.map((d) => ({ ...(d.data() as ProductClickEvent), id: d.id })),
      affiliateClicks: aSnap.docs.map((d) => ({ ...(d.data() as AffiliateClickEvent), id: d.id })),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'analytics');
  }
}

export async function fetchAnalyticsData(): Promise<{
  productClicks: ProductClickEvent[];
  affiliateClicks: AffiliateClickEvent[];
  activityLogs: AdminActivityLog[];
}> {
  const [clicks, logs] = await Promise.all([
    fetchClickAnalyticsData(250),
    fetchAdminActivityLogsPage(50, null),
  ]);
  return {
    productClicks: clicks.productClicks,
    affiliateClicks: clicks.affiliateClicks,
    activityLogs: logs.items,
  };
}

// ==========================================
// LEGAL CENTRE, PARTNERS, GRIEVANCE & IP REPORTS
// ==========================================

export async function fetchLegalPages(includeDrafts = false): Promise<LegalPageDoc[]> {
  const path = 'legal_pages';
  const defaults = buildDefaultLegalPages();
  try {
    const primary = includeDrafts
      ? [orderBy('sortOrder', 'asc'), limit(30)]
      : [where('status', '==', 'published'), orderBy('sortOrder', 'asc'), limit(30)];
    const fallback = includeDrafts
      ? [limit(30)]
      : [where('status', '==', 'published'), limit(30)];

    const snap = await getDocsWithIndexFallback(path, primary, fallback);
    if (snap.empty) {
      return includeDrafts ? defaults : defaults.filter((d) => d.status === 'published');
    }
    const dbMap = new Map<string, LegalPageDoc>();
    for (const d of snap.docs) {
      dbMap.set(d.id, { ...(d.data() as LegalPageDoc), id: d.id });
    }
    const merged: LegalPageDoc[] = defaults
      .map((def) => dbMap.get(def.id) ?? def)
      .filter((p) => includeDrafts || p.status === 'published');

    for (const [id, docItem] of dbMap.entries()) {
      if (!merged.some((m) => m.id === id) && (includeDrafts || docItem.status === 'published')) {
        merged.push(docItem);
      }
    }
    return merged.sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
  } catch (error) {
    if (includeDrafts) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
    return defaults;
  }
}

export async function saveLegalPage(
  page: LegalPageDoc,
  changeSummary = 'Updated legal page content',
): Promise<void> {
  const id = page.id || page.slug;
  const path = `legal_pages/${id}`;
  const user = auth.currentUser;
  const nextVersion = Math.max(1, Number(page.version || 1));
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'legal_pages', id), {
      id,
      slug: page.slug,
      title: sanitizeTextInput(page.title, 200),
      summary: sanitizeTextInput(page.summary, 600),
      sections: page.sections.slice(0, 25).map((s) => ({
        heading: sanitizeTextInput(s.heading, 200),
        body: sanitizeTextInput(s.body, 8000),
        ...(typeof s.requiresLegalReview === 'boolean'
          ? { requiresLegalReview: s.requiresLegalReview }
          : {}),
      })),
      status: page.status === 'draft' ? 'draft' : 'published',
      lastReviewedAt: page.lastReviewedAt || new Date().toISOString().slice(0, 10),
      version: nextVersion,
      lawyerReviewNotes: sanitizeTextInput(page.lawyerReviewNotes || '', 1200),
      requiresLegalReview: Boolean(page.requiresLegalReview),
      sortOrder: Number(page.sortOrder ?? 1),
      updatedBy: user?.email || 'admin',
      updatedAt: serverTimestamp(),
    });

    if (user) {
      const logId = makeId('plog');
      batch.set(doc(db, 'policy_change_logs', logId), {
        pageId: id,
        pageTitle: sanitizeTextInput(page.title, 200),
        version: nextVersion,
        changeSummary: sanitizeTextInput(changeSummary, 400) || 'Updated legal content',
        actorUid: user.uid,
        actorEmail: user.email || 'admin',
        createdAt: serverTimestamp(),
      });
    }
    appendAdminActivityToBatch(
      batch,
      'UPDATE',
      'legal_page',
      id,
      `Updated legal page "${page.title}" (v${nextVersion})`,
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchPolicyChangeLogsPage(
  pageSize = 25,
  cursor: FirestoreCursor = null,
): Promise<PaginatedResult<PolicyChangeLog>> {
  const path = 'policy_change_logs';
  try {
    return await runPaginatedQuery(
      path,
      pageSize,
      cursor,
      [orderBy('createdAt', 'desc'), orderBy(documentId(), 'desc')],
      [orderBy('createdAt', 'desc')],
      (d) => ({ ...(d.data() as PolicyChangeLog), id: d.id }),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchPolicyChangeLogs(): Promise<PolicyChangeLog[]> {
  const page = await fetchPolicyChangeLogsPage(25, null);
  return page.items;
}

export async function fetchAffiliatePartners(): Promise<AffiliatePartnerConfig[]> {
  const path = 'affiliate_partners';
  const defaults = buildDefaultAffiliatePartners();
  try {
    const snap = await getDocs(query(collection(db, path), limit(20)));
    if (snap.empty) {
      return defaults;
    }
    const dbMap = new Map<string, AffiliatePartnerConfig>();
    for (const d of snap.docs) {
      const raw = d.data() as AffiliatePartnerConfig;
      const defMatch = defaults.find((def) => def.id === d.id);
      dbMap.set(d.id, {
        ...raw,
        id: d.id,
        trackingParamName: raw.trackingParamName ?? defMatch?.trackingParamName ?? '',
        trackingTagValue: raw.trackingTagValue ?? defMatch?.trackingTagValue ?? '',
      });
    }
    const merged = defaults.map((def) => dbMap.get(def.id) ?? def);
    for (const [id, item] of dbMap.entries()) {
      if (!merged.some((m) => m.id === id)) merged.push(item);
    }
    return merged;
  } catch {
    return defaults;
  }
}

export async function saveAffiliatePartner(partner: AffiliatePartnerConfig): Promise<void> {
  const id = partner.id;
  const path = `affiliate_partners/${id}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'affiliate_partners', id), {
      id,
      platformKey: sanitizeTextInput(partner.platformKey, 60),
      partnerName: sanitizeTextInput(partner.partnerName, 120),
      accountStatus: partner.accountStatus,
      disclosureText: sanitizeTextInput(partner.disclosureText, 1200),
      approvedDomains: (partner.approvedDomains || [])
        .map((d) => sanitizeTextInput(d, 120))
        .filter(Boolean)
        .slice(0, 20),
      trackingParamName: sanitizeTextInput(partner.trackingParamName || '', 60),
      trackingTagValue: sanitizeTextInput(partner.trackingTagValue || '', 120),
      logoUrl: sanitizeTextInput(partner.logoUrl || '', 1000),
      logoAuthorised: Boolean(partner.logoAuthorised),
      linkAndContentRules: sanitizeTextInput(partner.linkAndContentRules || '', 1500),
      programTermsUrl: sanitizeTextInput(partner.programTermsUrl || '', 1000),
      privacyPolicyUrl: sanitizeTextInput(partner.privacyPolicyUrl || '', 1000),
      updatedAt: serverTimestamp(),
    });
    appendAdminActivityToBatch(
      batch,
      'UPDATE',
      'affiliate_partner',
      id,
      `Updated affiliate partner "${partner.partnerName}" (${partner.accountStatus})`,
    );
    await batch.commit();
  } catch (error) {
    recordDatabaseFailure('WRITE', path, error);
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchLegalSettings(): Promise<LegalComplianceSettings> {
  try {
    const snap = await getDoc(doc(db, 'legal_settings', 'main'));
    if (snap.exists()) {
      return {
        ...DEFAULT_LEGAL_SETTINGS,
        ...(snap.data() as Partial<LegalComplianceSettings>),
      };
    }
    return DEFAULT_LEGAL_SETTINGS;
  } catch {
    return DEFAULT_LEGAL_SETTINGS;
  }
}

export async function saveLegalSettings(settings: LegalComplianceSettings): Promise<void> {
  const path = 'legal_settings/main';
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'legal_settings', 'main'), {
      brandName: sanitizeTextInput(settings.brandName, 120),
      contactEmail: sanitizeTextInput(settings.contactEmail, 200),
      legalOwnerPlaceholder: sanitizeTextInput(settings.legalOwnerPlaceholder, 240),
      businessEntityStatus: sanitizeTextInput(settings.businessEntityStatus, 300),
      registeredAddressPlaceholder: sanitizeTextInput(settings.registeredAddressPlaceholder, 400),
      phonePlaceholder: sanitizeTextInput(settings.phonePlaceholder, 120),
      grievanceOfficerPlaceholder: sanitizeTextInput(settings.grievanceOfficerPlaceholder, 300),
      gstinPanPlaceholder: sanitizeTextInput(settings.gstinPanPlaceholder, 120),
      amazonRequiredStatement: sanitizeTextInput(settings.amazonRequiredStatement, 400),
      productPriceNotice: sanitizeTextInput(settings.productPriceNotice, 600),
      defaultAffiliateLabel: sanitizeTextInput(settings.defaultAffiliateLabel, 200),
      analyticsConsentRequired: Boolean(settings.analyticsConsentRequired),
      cookieRetentionDays: Math.min(730, Math.max(1, Number(settings.cookieRetentionDays || 180))),
      dataRetentionSummary: sanitizeTextInput(settings.dataRetentionSummary, 1000),
      updatedAt: serverTimestamp(),
    });
    appendAdminActivityToBatch(
      batch,
      'UPDATE',
      'legal_settings',
      'main',
      'Updated legal & compliance settings',
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function submitGrievanceReport(input: {
  category: GrievanceCategory;
  senderName: string;
  senderEmail: string;
  orderOrProductRef?: string;
  message: string;
  consentAcknowledged: boolean;
}): Promise<string> {
  const id = makeId('grv');
  const referenceNumber = generateComplianceReference('SA-GRV');
  const path = `grievance_reports/${id}`;
  const payload: Record<string, unknown> = {
    id,
    referenceNumber,
    category: input.category,
    senderName: sanitizeTextInput(input.senderName, 120),
    senderEmail: input.senderEmail.trim().slice(0, 200),
    orderOrProductRef: sanitizeTextInput(input.orderOrProductRef || '', 160),
    message: sanitizeTextInput(input.message, 2500),
    consentAcknowledged: true,
    status: 'open',
    adminResponseNote: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (auth.currentUser?.uid) {
    payload.userId = auth.currentUser.uid;
  }
  try {
    await setDoc(doc(db, 'grievance_reports', id), payload);
    return referenceNumber;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchGrievanceReportsPage(
  pageSize = 25,
  cursor: FirestoreCursor = null,
): Promise<PaginatedResult<GrievanceReport>> {
  const path = 'grievance_reports';
  try {
    return await runPaginatedQuery(
      path,
      pageSize,
      cursor,
      [orderBy('createdAt', 'desc'), orderBy(documentId(), 'desc')],
      [orderBy('createdAt', 'desc')],
      (d) => ({ ...(d.data() as GrievanceReport), id: d.id }),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchGrievanceReports(): Promise<GrievanceReport[]> {
  const page = await fetchGrievanceReportsPage(25, null);
  return page.items;
}

export async function updateGrievanceReport(
  id: string,
  status: GrievanceStatus,
  adminResponseNote: string,
): Promise<void> {
  const path = `grievance_reports/${id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'grievance_reports', id), {
      status,
      adminResponseNote: sanitizeTextInput(adminResponseNote, 2000),
      updatedAt: serverTimestamp(),
    });
    appendAdminActivityToBatch(
      batch,
      'UPDATE',
      'grievance_report',
      id,
      `Updated grievance status to ${status}`,
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteGrievanceReport(id: string): Promise<void> {
  const path = `grievance_reports/${id}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'grievance_reports', id));
    appendAdminActivityToBatch(
      batch,
      'DELETE',
      'grievance_report',
      id,
      'Deleted grievance report record',
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function submitIpReport(input: {
  reportType: IpReportType;
  claimantName: string;
  claimantEmail: string;
  affectedUrlOrProduct: string;
  ownershipDetails: string;
  requestedAction: 'Remove Content' | 'Update Attribution' | 'Replace Image';
  goodFaithDeclaration: boolean;
}): Promise<string> {
  const id = makeId('ipr');
  const referenceNumber = generateComplianceReference('SA-IP');
  const path = `ip_reports/${id}`;
  try {
    await setDoc(doc(db, 'ip_reports', id), {
      id,
      referenceNumber,
      reportType: input.reportType,
      claimantName: sanitizeTextInput(input.claimantName, 120),
      claimantEmail: input.claimantEmail.trim().slice(0, 200),
      affectedUrlOrProduct: sanitizeTextInput(input.affectedUrlOrProduct, 500),
      ownershipDetails: sanitizeTextInput(input.ownershipDetails, 2500),
      requestedAction: input.requestedAction,
      goodFaithDeclaration: true,
      status: 'open',
      adminResolutionNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return referenceNumber;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchIpReportsPage(
  pageSize = 25,
  cursor: FirestoreCursor = null,
): Promise<PaginatedResult<IpInfringementReport>> {
  const path = 'ip_reports';
  try {
    return await runPaginatedQuery(
      path,
      pageSize,
      cursor,
      [orderBy('createdAt', 'desc'), orderBy(documentId(), 'desc')],
      [orderBy('createdAt', 'desc')],
      (d) => ({ ...(d.data() as IpInfringementReport), id: d.id }),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchIpReports(): Promise<IpInfringementReport[]> {
  const page = await fetchIpReportsPage(25, null);
  return page.items;
}

export async function updateIpReport(
  id: string,
  status: IpReportStatus,
  adminResolutionNote: string,
): Promise<void> {
  const path = `ip_reports/${id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'ip_reports', id), {
      status,
      adminResolutionNote: sanitizeTextInput(adminResolutionNote, 2000),
      updatedAt: serverTimestamp(),
    });
    appendAdminActivityToBatch(
      batch,
      'UPDATE',
      'ip_report',
      id,
      `Updated IP report status to ${status}`,
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteIpReport(id: string): Promise<void> {
  const path = `ip_reports/${id}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'ip_reports', id));
    appendAdminActivityToBatch(batch, 'DELETE', 'ip_report', id, 'Deleted IP report record');
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteUserOwnedData(uid: string): Promise<void> {
  const path = `profiles/${uid}`;
  try {
    const [wishSnap, cartSnap, styleSnap] = await Promise.all([
      getDocs(query(collection(db, 'wishlists', uid, 'items'), limit(200))),
      getDocs(query(collection(db, 'carts', uid, 'items'), limit(200))),
      getDocs(query(collection(db, 'profiles', uid, 'style_collections'), limit(200))),
    ]);

    const refsToDelete = [
      ...wishSnap.docs.map((d) => d.ref),
      ...cartSnap.docs.map((d) => d.ref),
      ...styleSnap.docs.map((d) => d.ref),
      doc(db, 'profiles', uid),
    ];

    const chunks = chunkOperations(refsToDelete, FIRESTORE_SAFE_BATCH_LIMIT);
    for (const chunk of chunks) {
      const batch = writeBatch(db);
      for (const ref of chunk) {
        batch.delete(ref);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function getPlatformBadgeLabel(platform: ShoppingPlatform): string {
  return platform;
}

// ==========================================
// VISITOR STYLE COLLECTIONS (PER-USER)
// ==========================================

export async function fetchUserStyleCollections(uid: string): Promise<UserStyleCollection[]> {
  const path = `profiles/${uid}/style_collections`;
  try {
    const snap = await getDocs(
      query(collection(db, 'profiles', uid, 'style_collections'), limit(50)),
    );
    return snap.docs.map((d) => ({ ...(d.data() as UserStyleCollection), id: d.id }));
  } catch (error) {
    recordDatabaseFailure('LIST', path, error);
    return [];
  }
}

export async function saveUserStyleCollection(
  uid: string,
  col: UserStyleCollection,
  isNew: boolean,
): Promise<void> {
  const id = col.id || makeId('scol');
  const path = `profiles/${uid}/style_collections/${id}`;
  try {
    const docRef = doc(db, 'profiles', uid, 'style_collections', id);
    if (isNew) {
      await setDoc(docRef, {
        id,
        userId: uid,
        name: sanitizeTextInput(col.name, 80) || 'Untitled Edit',
        description: sanitizeTextInput(col.description || '', 300),
        productIds: (col.productIds || []).slice(0, 50),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        name: sanitizeTextInput(col.name, 80) || 'Untitled Edit',
        description: sanitizeTextInput(col.description || '', 300),
        productIds: (col.productIds || []).slice(0, 50),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    recordDatabaseFailure(isNew ? 'CREATE' : 'UPDATE', path, error);
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteUserStyleCollection(uid: string, collectionId: string): Promise<void> {
  const path = `profiles/${uid}/style_collections/${collectionId}`;
  try {
    await deleteDoc(doc(db, 'profiles', uid, 'style_collections', collectionId));
  } catch (error) {
    recordDatabaseFailure('DELETE', path, error);
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ==========================================
// ADMIN SECURITY REGISTRY & SYSTEM BACKUPS
// ==========================================

export async function fetchAdminsRegistry(): Promise<Array<{ uid: string; email: string; createdAt?: unknown }>> {
  const path = 'admins';
  try {
    const snap = await getDocs(query(collection(db, path), limit(50)));
    return snap.docs.map((d) => ({ ...(d.data() as { uid: string; email: string; createdAt?: unknown }), uid: d.id }));
  } catch (error) {
    recordDatabaseFailure('LIST', path, error);
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addAdminRegistryEntry(uid: string, email: string): Promise<void> {
  const cleanUid = uid.trim();
  const cleanEmail = email.trim().toLowerCase();
  const path = `admins/${cleanUid}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'admins', cleanUid), {
      uid: cleanUid,
      email: cleanEmail,
      createdAt: serverTimestamp(),
    });
    appendAdminActivityToBatch(
      batch,
      'GRANT_ADMIN',
      'admin',
      cleanUid,
      `Granted admin access to ${cleanEmail}`,
    );
    await batch.commit();
  } catch (error) {
    recordDatabaseFailure('WRITE', path, error);
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeAdminRegistryEntry(uid: string, email: string): Promise<void> {
  const path = `admins/${uid}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'admins', uid));
    appendAdminActivityToBatch(
      batch,
      'REVOKE_ADMIN',
      'admin',
      uid,
      `Revoked admin access for ${email}`,
    );
    await batch.commit();
  } catch (error) {
    recordDatabaseFailure('DELETE', path, error);
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function buildFullSiteSnapshot(): Promise<SystemBackupRecord['snapshot']> {
  const [
    products,
    categories,
    collections,
    banners,
    legalPages,
    affiliatePartners,
    websiteSettings,
    legalSettings,
  ] = await Promise.all([
    fetchAdminProducts(),
    fetchCategories(true),
    fetchCollections(true),
    fetchBanners(true),
    fetchLegalPages(true),
    fetchAffiliatePartners(),
    fetchWebsiteSettings(),
    fetchLegalSettings(),
  ]);

  const stripTimestamps = <T extends Record<string, unknown>>(row: T): T => {
    const clone = { ...row };
    delete clone.createdAt;
    delete clone.updatedAt;
    return clone;
  };

  return {
    products: products.map((p) => stripTimestamps(p as unknown as Record<string, unknown>) as unknown as Product),
    categories: categories.map((c) => stripTimestamps(c as unknown as Record<string, unknown>) as unknown as Category),
    collections: collections.map((c) => stripTimestamps(c as unknown as Record<string, unknown>) as unknown as Collection),
    banners: banners.map((b) => stripTimestamps(b as unknown as Record<string, unknown>) as unknown as Banner),
    legalPages: legalPages.map((l) => stripTimestamps(l as unknown as Record<string, unknown>) as unknown as LegalPageDoc),
    affiliatePartners: affiliatePartners.map((a) => stripTimestamps(a as unknown as Record<string, unknown>) as unknown as AffiliatePartnerConfig),
    websiteSettings: stripTimestamps(websiteSettings as unknown as Record<string, unknown>) as unknown as WebsiteSettings,
    legalSettings: stripTimestamps(legalSettings as unknown as Record<string, unknown>) as unknown as LegalComplianceSettings,
  };
}

export async function fetchSystemBackups(): Promise<SystemBackupRecord[]> {
  const path = 'system_backups';
  try {
    const snap = await getDocsWithIndexFallback(
      path,
      [orderBy('createdAt', 'desc'), orderBy(documentId(), 'desc'), limit(25)],
      [orderBy('createdAt', 'desc'), limit(25)],
    );
    return snap.docs.map((d) => ({ ...(d.data() as SystemBackupRecord), id: d.id }));
  } catch (error) {
    recordDatabaseFailure('LIST', path, error);
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createSystemBackup(
  label: string,
  checksum: string,
  snapshot: SystemBackupRecord['snapshot'],
): Promise<string> {
  const id = makeId('bkp');
  const path = `system_backups/${id}`;
  const actorEmail = auth.currentUser?.email || 'admin@styleaura.local';
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'system_backups', id), {
      id,
      label: sanitizeTextInput(label, 120) || `Snapshot ${new Date().toISOString().slice(0, 10)}`,
      checksum: sanitizeTextInput(checksum, 128),
      createdBy: sanitizeTextInput(actorEmail, 200),
      counts: {
        products: snapshot.products.length,
        categories: snapshot.categories.length,
        collections: snapshot.collections.length,
        banners: snapshot.banners.length,
        legalPages: snapshot.legalPages.length,
        affiliatePartners: snapshot.affiliatePartners.length,
      },
      snapshot,
      createdAt: serverTimestamp(),
    });
    appendAdminActivityToBatch(
      batch,
      'BACKUP_CREATE',
      'system_backup',
      id,
      `Created recovery backup "${label}" (${snapshot.products.length} products)`,
    );
    await batch.commit();
    return id;
  } catch (error) {
    recordDatabaseFailure('CREATE', path, error);
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteSystemBackup(id: string, label: string): Promise<void> {
  const path = `system_backups/${id}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'system_backups', id));
    appendAdminActivityToBatch(
      batch,
      'BACKUP_DELETE',
      'system_backup',
      id,
      `Deleted backup "${label}"`,
    );
    await batch.commit();
  } catch (error) {
    recordDatabaseFailure('DELETE', path, error);
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function restoreSnapshotToFirestore(
  snapshot: SystemBackupRecord['snapshot'],
): Promise<{ restoredProducts: number; restoredCategories: number }> {
  const path = 'catalog-restore';
  try {
    const operations: Array<{ col: string; id: string; data: Record<string, unknown> }> = [];
    for (const cat of snapshot.categories) {
      if (!cat.id) continue;
      operations.push({
        col: 'categories',
        id: cat.id,
        data: { ...cat, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
      });
    }
    for (const prod of snapshot.products) {
      if (!prod.id) continue;
      operations.push({
        col: 'products',
        id: prod.id,
        data: { ...prod, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
      });
    }
    for (const col of snapshot.collections) {
      if (!col.id) continue;
      operations.push({
        col: 'collections',
        id: col.id,
        data: { ...col, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
      });
    }
    for (const ban of snapshot.banners) {
      if (!ban.id) continue;
      operations.push({
        col: 'banners',
        id: ban.id,
        data: { ...ban, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
      });
    }

    const chunks = chunkOperations(operations, FIRESTORE_SAFE_BATCH_LIMIT);
    if (chunks.length === 0) {
      await logAdminActivity(
        'BACKUP_RESTORE',
        'catalog',
        'restore',
        `Restored ${snapshot.products.length} products and ${snapshot.categories.length} categories from verified snapshot`,
      );
    } else {
      for (let i = 0; i < chunks.length; i++) {
        const batch = writeBatch(db);
        for (const op of chunks[i]) {
          batch.set(doc(db, op.col, op.id), op.data);
        }
        if (i === chunks.length - 1) {
          appendAdminActivityToBatch(
            batch,
            'BACKUP_RESTORE',
            'catalog',
            'restore',
            `Restored ${snapshot.products.length} products and ${snapshot.categories.length} categories from verified snapshot`,
          );
        }
        await batch.commit();
      }
    }
    return {
      restoredProducts: snapshot.products.length,
      restoredCategories: snapshot.categories.length,
    };
  } catch (error) {
    recordDatabaseFailure('RESTORE', path, error);
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
