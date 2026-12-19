import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useAuth } from './AuthContext';
import {
  addToUserWishlist,
  deleteUserStyleCollection,
  fetchAffiliatePartners,
  fetchBanners,
  fetchCategories,
  fetchCollections,
  fetchLegalPages,
  fetchLegalSettings,
  fetchPublishedProducts,
  fetchUserCart,
  fetchUserStyleCollections,
  fetchUserWishlist,
  fetchWebsiteSettings,
  removeFromUserWishlist,
  removeUserCartItem,
  saveUserStyleCollection,
  upsertUserCartItem,
} from '../services/firestoreService';
import { DEFAULT_WEBSITE_SETTINGS } from '../services/seedData';
import type {
  AffiliatePartnerConfig,
  Banner,
  CartItem,
  Category,
  Collection,
  LegalComplianceSettings,
  LegalPageDoc,
  Product,
  ShoppingPlatform,
  UserStyleCollection,
  WebsiteSettings,
} from '../types';
import {
  buildDefaultAffiliatePartners,
  buildDefaultLegalPages,
  DEFAULT_LEGAL_SETTINGS,
} from '../utils/compliance';
import { isFreshCacheTimestamp } from '../utils/firestorePagination';

const GUEST_WISHLIST_KEY = 'aetheria_guest_wishlist_v1';
const GUEST_CART_KEY = 'aetheria_guest_cart_v1';
const COMPARE_KEY = 'aetheria_compare_ids_v1';
const USER_COLLECTIONS_KEY = 'styleaura_user_collections_v1';
const CATALOG_CACHE_KEY = 'styleaura_catalog_cache_v1';
const CATALOG_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const CATALOG_VISIBILITY_REVALIDATE_MS = 15 * 1000;

interface CachedStorefrontPayload {
  cachedAt: number;
  products: Product[];
  categories: Category[];
  collections: Collection[];
  banners: Banner[];
  settings: WebsiteSettings;
  legalPages: LegalPageDoc[];
  legalSettings: LegalComplianceSettings;
  affiliatePartners: AffiliatePartnerConfig[];
}

interface StoreContextValue {
  loading: boolean;
  syncing: boolean;
  products: Product[];
  categories: Category[];
  collections: Collection[];
  banners: Banner[];
  settings: WebsiteSettings;
  legalPages: LegalPageDoc[];
  legalSettings: LegalComplianceSettings;
  affiliatePartners: AffiliatePartnerConfig[];
  getPartnerByPlatform: (platform: ShoppingPlatform) => AffiliatePartnerConfig | undefined;
  wishlistIds: string[];
  cartItems: CartItem[];
  compareIds: string[];
  userCollections: UserStyleCollection[];
  cartDrawerOpen: boolean;
  setCartDrawerOpen: (open: boolean) => void;
  toggleWishlist: (productId: string) => Promise<void>;
  isInWishlist: (productId: string) => boolean;
  addToCart: (productId: string, variantLabel?: string) => Promise<void>;
  updateCartQuantity: (itemId: string, quantity: number) => Promise<void>;
  removeFromCart: (itemId: string) => Promise<void>;
  toggleCompare: (productId: string) => void;
  clearCompare: () => void;
  createStyleCollection: (name: string, description?: string, initialProductId?: string) => Promise<UserStyleCollection>;
  renameStyleCollection: (collectionId: string, name: string, description?: string) => Promise<void>;
  deleteStyleCollection: (collectionId: string) => Promise<void>;
  toggleProductInStyleCollection: (collectionId: string, productId: string) => Promise<void>;
  clearLocalSessionData: () => void;
  refreshCatalog: () => Promise<void>;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function readCatalogCache(): CachedStorefrontPayload | null {
  try {
    const raw = localStorage.getItem(CATALOG_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedStorefrontPayload;
    if (
      !parsed ||
      typeof parsed.cachedAt !== 'number' ||
      Date.now() - parsed.cachedAt > CATALOG_CACHE_TTL_MS ||
      !Array.isArray(parsed.products) ||
      parsed.products.length === 0 ||
      !Array.isArray(parsed.categories) ||
      parsed.categories.length === 0
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeCatalogCache(payload: Omit<CachedStorefrontPayload, 'cachedAt'>): void {
  try {
    if (payload.products.length === 0) return;
    localStorage.setItem(
      CATALOG_CACHE_KEY,
      JSON.stringify({
        cachedAt: Date.now(),
        ...payload,
      }),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const { authReady, user } = useAuth();
  const [initialCache] = useState<CachedStorefrontPayload | null>(() => readCatalogCache());
  const [loading, setLoading] = useState<boolean>(() => !initialCache);
  const [syncing, setSyncing] = useState<boolean>(true);
  const [products, setProducts] = useState<Product[]>(() => initialCache?.products ?? []);
  const [categories, setCategories] = useState<Category[]>(() => initialCache?.categories ?? []);
  const [collections, setCollections] = useState<Collection[]>(() => initialCache?.collections ?? []);
  const [banners, setBanners] = useState<Banner[]>(() => initialCache?.banners ?? []);
  const [settings, setSettings] = useState<WebsiteSettings>(
    () => initialCache?.settings ?? DEFAULT_WEBSITE_SETTINGS,
  );
  const [legalPages, setLegalPages] = useState<LegalPageDoc[]>(
    () => initialCache?.legalPages ?? buildDefaultLegalPages(),
  );
  const [legalSettings, setLegalSettings] = useState<LegalComplianceSettings>(
    () => initialCache?.legalSettings ?? DEFAULT_LEGAL_SETTINGS,
  );
  const [affiliatePartners, setAffiliatePartners] = useState<AffiliatePartnerConfig[]>(
    () => initialCache?.affiliatePartners ?? buildDefaultAffiliatePartners(),
  );
  const [wishlistIds, setWishlistIds] = useState<string[]>(() =>
    readLocalJson<string[]>(GUEST_WISHLIST_KEY, []),
  );
  const [cartItems, setCartItems] = useState<CartItem[]>(() =>
    readLocalJson<CartItem[]>(GUEST_CART_KEY, []),
  );
  const [compareIds, setCompareIds] = useState<string[]>(() =>
    readLocalJson<string[]>(COMPARE_KEY, []),
  );
  const [userCollections, setUserCollections] = useState<UserStyleCollection[]>(() =>
    readLocalJson<UserStyleCollection[]>(USER_COLLECTIONS_KEY, []),
  );
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);

  const refreshSeqRef = useRef(0);
  const lastSyncAtRef = useRef<number>(0);

  const refreshCatalog = useCallback(async () => {
    const seq = ++refreshSeqRef.current;
    setSyncing(true);
    try {
      const [prods, cats, cols, bans, siteSettings, legalDocs, legalCfg, partners] =
        await Promise.all([
          fetchPublishedProducts(false),
          fetchCategories(false),
          fetchCollections(false),
          fetchBanners(false),
          fetchWebsiteSettings(),
          fetchLegalPages(false),
          fetchLegalSettings(),
          fetchAffiliatePartners(),
        ]);
      if (seq !== refreshSeqRef.current) return;
      lastSyncAtRef.current = Date.now();
      setProducts(prods);
      setCategories(cats);
      setCollections(cols);
      setBanners(bans);
      setSettings(siteSettings);
      setLegalPages(legalDocs);
      setLegalSettings(legalCfg);
      setAffiliatePartners(partners);
      writeCatalogCache({
        products: prods,
        categories: cats,
        collections: cols,
        banners: bans,
        settings: siteSettings,
        legalPages: legalDocs,
        legalSettings: legalCfg,
        affiliatePartners: partners,
      });
    } finally {
      if (seq === refreshSeqRef.current) {
        setLoading(false);
        setSyncing(false);
      }
    }
  }, []);

  useEffect(() => {
    void refreshCatalog();
  }, [refreshCatalog]);

  useEffect(() => {
    const handleStorage = (evt: StorageEvent) => {
      if (evt.key !== CATALOG_CACHE_KEY || !evt.newValue) return;
      const fresh = readCatalogCache();
      if (!fresh) return;
      lastSyncAtRef.current = fresh.cachedAt;
      setProducts(fresh.products);
      setCategories(fresh.categories);
      setCollections(fresh.collections);
      setBanners(fresh.banners);
      setSettings(fresh.settings);
      setLegalPages(fresh.legalPages);
      setLegalSettings(fresh.legalSettings);
      setAffiliatePartners(fresh.affiliatePartners);
      setLoading(false);
    };

    const handleVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      if (!isFreshCacheTimestamp(lastSyncAtRef.current, Date.now(), CATALOG_VISIBILITY_REVALIDATE_MS)) {
        void refreshCatalog();
      }
    };

    window.addEventListener('storage', handleStorage);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('storage', handleStorage);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [refreshCatalog]);

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setWishlistIds(readLocalJson<string[]>(GUEST_WISHLIST_KEY, []));
      setCartItems(readLocalJson<CartItem[]>(GUEST_CART_KEY, []));
      setUserCollections(readLocalJson<UserStyleCollection[]>(USER_COLLECTIONS_KEY, []));
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const [wish, cart, styleCols] = await Promise.all([
          fetchUserWishlist(user.uid),
          fetchUserCart(user.uid),
          fetchUserStyleCollections(user.uid),
        ]);
        if (!cancelled) {
          setWishlistIds(wish);
          setCartItems(cart);
          setUserCollections(styleCols);
        }
      } catch {
        // Ignore if user lacks permissions
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  useEffect(() => {
    if (settings.seoTitle) {
      document.title = settings.seoTitle;
    } else if (settings.siteName) {
      document.title = `${settings.siteName} — Editorial Product Discovery`;
    }
  }, [settings]);

  const getPartnerByPlatform = useCallback(
    (platform: ShoppingPlatform) =>
      affiliatePartners.find(
        (p) => p.platformKey.toLowerCase() === platform.toLowerCase(),
      ),
    [affiliatePartners],
  );

  const toggleWishlist = async (productId: string) => {
    const exists = wishlistIds.includes(productId);
    const next = exists
      ? wishlistIds.filter((id) => id !== productId)
      : [...wishlistIds, productId];
    setWishlistIds(next);

    if (!user) {
      localStorage.setItem(GUEST_WISHLIST_KEY, JSON.stringify(next));
      return;
    }

    try {
      if (exists) {
        await removeFromUserWishlist(user.uid, productId);
      } else {
        await addToUserWishlist(user.uid, productId);
      }
    } catch {
      localStorage.setItem(GUEST_WISHLIST_KEY, JSON.stringify(next));
    }
  };

  const isInWishlist = (productId: string) => wishlistIds.includes(productId);

  const addToCart = async (productId: string, variantLabel = 'Standard') => {
    const existing = cartItems.find(
      (item) => item.productId === productId && (item.variantLabel || 'Standard') === variantLabel,
    );
    const nextQty = Math.min(20, (existing?.quantity ?? 0) + 1);
    const itemId = existing?.id || productId;
    const updatedList = existing
      ? cartItems.map((i) => (i.id === itemId ? { ...i, quantity: nextQty } : i))
      : [
          ...cartItems,
          {
            id: itemId,
            userId: user?.uid || 'guest',
            productId,
            variantLabel,
            quantity: 1,
          },
        ];

    setCartItems(updatedList);
    setCartDrawerOpen(true);

    if (!user) {
      localStorage.setItem(GUEST_CART_KEY, JSON.stringify(updatedList));
      return;
    }

    try {
      await upsertUserCartItem(
        user.uid,
        productId,
        variantLabel,
        nextQty,
        existing ? itemId : undefined,
      );
    } catch {
      localStorage.setItem(GUEST_CART_KEY, JSON.stringify(updatedList));
    }
  };

  const updateCartQuantity = async (itemId: string, quantity: number) => {
    if (quantity <= 0) {
      await removeFromCart(itemId);
      return;
    }
    const capped = Math.min(20, quantity);
    const next = cartItems.map((i) => (i.id === itemId ? { ...i, quantity: capped } : i));
    setCartItems(next);
    if (!user) {
      localStorage.setItem(GUEST_CART_KEY, JSON.stringify(next));
      return;
    }
    const target = next.find((i) => i.id === itemId);
    if (target) {
      try {
        await upsertUserCartItem(
          user.uid,
          target.productId,
          target.variantLabel || 'Standard',
          capped,
          itemId,
        );
      } catch {
        localStorage.setItem(GUEST_CART_KEY, JSON.stringify(next));
      }
    }
  };

  const removeFromCart = async (itemId: string) => {
    const next = cartItems.filter((i) => i.id !== itemId);
    setCartItems(next);
    if (!user) {
      localStorage.setItem(GUEST_CART_KEY, JSON.stringify(next));
      return;
    }
    try {
      await removeUserCartItem(user.uid, itemId);
    } catch {
      localStorage.setItem(GUEST_CART_KEY, JSON.stringify(next));
    }
  };

  const toggleCompare = (productId: string) => {
    setCompareIds((prev) => {
      const exists = prev.includes(productId);
      const next = exists
        ? prev.filter((id) => id !== productId)
        : [...prev.slice(-3), productId];
      localStorage.setItem(COMPARE_KEY, JSON.stringify(next));
      return next;
    });
  };

  const clearCompare = () => {
    setCompareIds([]);
    localStorage.setItem(COMPARE_KEY, JSON.stringify([]));
  };

  const createStyleCollection = async (
    name: string,
    description = '',
    initialProductId?: string,
  ): Promise<UserStyleCollection> => {
    const id = `scol-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newCol: UserStyleCollection = {
      id,
      userId: user?.uid || 'guest',
      name: name.trim().slice(0, 80) || 'My Style Edit',
      description: description.trim().slice(0, 300),
      productIds: initialProductId ? [initialProductId] : [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const next = [newCol, ...userCollections];
    setUserCollections(next);
    if (!user) {
      localStorage.setItem(USER_COLLECTIONS_KEY, JSON.stringify(next));
      return newCol;
    }
    try {
      await saveUserStyleCollection(user.uid, newCol, true);
    } catch {
      localStorage.setItem(USER_COLLECTIONS_KEY, JSON.stringify(next));
    }
    return newCol;
  };

  const renameStyleCollection = async (
    collectionId: string,
    name: string,
    description?: string,
  ) => {
    const cleanName = name.trim().slice(0, 80);
    if (!cleanName) return;
    const next = userCollections.map((c) =>
      c.id === collectionId
        ? {
            ...c,
            name: cleanName,
            ...(typeof description === 'string' ? { description: description.slice(0, 300) } : {}),
            updatedAt: new Date().toISOString(),
          }
        : c,
    );
    setUserCollections(next);
    const updated = next.find((c) => c.id === collectionId);
    if (!user) {
      localStorage.setItem(USER_COLLECTIONS_KEY, JSON.stringify(next));
      return;
    }
    if (updated) {
      try {
        await saveUserStyleCollection(user.uid, updated, false);
      } catch {
        localStorage.setItem(USER_COLLECTIONS_KEY, JSON.stringify(next));
      }
    }
  };

  const deleteStyleCollection = async (collectionId: string) => {
    const next = userCollections.filter((c) => c.id !== collectionId);
    setUserCollections(next);
    if (!user) {
      localStorage.setItem(USER_COLLECTIONS_KEY, JSON.stringify(next));
      return;
    }
    try {
      await deleteUserStyleCollection(user.uid, collectionId);
    } catch {
      localStorage.setItem(USER_COLLECTIONS_KEY, JSON.stringify(next));
    }
  };

  const toggleProductInStyleCollection = async (
    collectionId: string,
    productId: string,
  ) => {
    const next = userCollections.map((c) => {
      if (c.id !== collectionId) return c;
      const exists = c.productIds.includes(productId);
      const productIds = exists
        ? c.productIds.filter((id) => id !== productId)
        : [...c.productIds.slice(-49), productId];
      return { ...c, productIds, updatedAt: new Date().toISOString() };
    });
    setUserCollections(next);
    const updated = next.find((c) => c.id === collectionId);
    if (!user) {
      localStorage.setItem(USER_COLLECTIONS_KEY, JSON.stringify(next));
      return;
    }
    if (updated) {
      try {
        await saveUserStyleCollection(user.uid, updated, false);
      } catch {
        localStorage.setItem(USER_COLLECTIONS_KEY, JSON.stringify(next));
      }
    }
  };

  const clearLocalSessionData = () => {
    setWishlistIds([]);
    setCartItems([]);
    setCompareIds([]);
    setUserCollections([]);
    try {
      localStorage.removeItem(GUEST_WISHLIST_KEY);
      localStorage.removeItem(GUEST_CART_KEY);
      localStorage.removeItem(COMPARE_KEY);
      localStorage.removeItem(USER_COLLECTIONS_KEY);
    } catch {
      // Ignore storage error
    }
  };

  return (
    <StoreContext.Provider
      value={{
        loading,
        syncing,
        products,
        categories,
        collections,
        banners,
        settings,
        legalPages,
        legalSettings,
        affiliatePartners,
        getPartnerByPlatform,
        wishlistIds,
        cartItems,
        compareIds,
        userCollections,
        cartDrawerOpen,
        setCartDrawerOpen,
        toggleWishlist,
        isInWishlist,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        toggleCompare,
        clearCompare,
        createStyleCollection,
        renameStyleCollection,
        deleteStyleCollection,
        toggleProductInStyleCollection,
        clearLocalSessionData,
        refreshCatalog,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error('useStore must be used inside StoreProvider');
  }
  return ctx;
}
