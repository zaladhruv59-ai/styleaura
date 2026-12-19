import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowLeftRight,
  BookmarkPlus,
  Box,
  Check,
  ExternalLink,
  Heart,
  Image as ImageIcon,
  Plus,
  Share2,
  ShoppingBag,
  Sparkles,
  Star,
} from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { DisclosureStrip } from '../components/compliance/DisclosureStrip';
import { GlbModelViewer } from '../components/editorial/GlbModelViewer';
import { ProductPerspectiveStage } from '../components/editorial/ProductPerspectiveStage';
import { ProductDetailSkeleton } from '../components/ui/EditorialSkeletons';
import { useAuth } from '../contexts/AuthContext';
import { useStore } from '../contexts/StoreContext';
import {
  fetchProductBySlug,
  fetchProductReviewsPage,
  type FirestoreCursor,
  recordAffiliateClick,
  recordProductClick,
  submitProductReview,
} from '../services/firestoreService';
import type { Product, Review, ShoppingPlatform } from '../types';
import { getNormalizedProductOffers } from '../utils/affiliateTools';
import {
  calculateDiscountPercent,
  formatINR,
  validateSafeHref,
} from '../utils/catalog';
import { getPartnerComplianceMeta, PRODUCT_PRICE_DISCLAIMER } from '../utils/compliance';
import { recommendSimilarProducts } from '../utils/recommendations';

function formatTimestamp(ts: unknown): string | null {
  if (!ts) return null;
  if (typeof ts === 'string') return ts.slice(0, 10);
  if (
    typeof ts === 'object' &&
    ts !== null &&
    'toDate' in ts &&
    typeof (ts as { toDate: () => Date }).toDate === 'function'
  ) {
    return (ts as { toDate: () => Date }).toDate().toISOString().slice(0, 10);
  }
  return null;
}

export function ProductDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { user, isAdmin } = useAuth();
  const {
    products,
    legalSettings,
    getPartnerByPlatform,
    isInWishlist,
    toggleWishlist,
    compareIds,
    toggleCompare,
    addToCart,
    userCollections,
    createStyleCollection,
    toggleProductInStyleCollection,
  } = useStore();

  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'photos' | 'glb'>('photos');
  const [selectedVariants, setSelectedVariants] = useState<Record<string, string>>({});
  const [reviews, setReviews] = useState<Review[]>([]);
  const [reviewsCursor, setReviewsCursor] = useState<FirestoreCursor>(null);
  const [hasMoreReviews, setHasMoreReviews] = useState(false);
  const [loadingMoreReviews, setLoadingMoreReviews] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewNotice, setReviewNotice] = useState('');
  const [copiedNotice, setCopiedNotice] = useState(false);

  // Style collection quick-add state
  const [collectionMenuOpen, setCollectionMenuOpen] = useState(false);
  const [newCollectionName, setNewCollectionName] = useState('');

  // Smart recommendations filter state
  const [recMode, setRecMode] = useState<'best' | 'budget' | 'category'>('best');
  const [recPlatform, setRecPlatform] = useState<ShoppingPlatform | 'all'>('all');

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    setLoading(true);
    setViewMode('photos');

    void (async () => {
      const localMatch = products.find((p) => p.slug === slug);
      const loaded = localMatch || (await fetchProductBySlug(slug, isAdmin));
      if (cancelled) return;
      setProduct(loaded);
      setLoading(false);

      if (loaded) {
        const defaults: Record<string, string> = {};
        for (const v of loaded.variants ?? []) {
          if (v.options.length > 0) defaults[v.name] = v.options[0];
        }
        setSelectedVariants(defaults);
        void recordProductClick(loaded, legalSettings.analyticsConsentRequired);
        const revPage = await fetchProductReviewsPage(loaded.id, 10, null);
        if (!cancelled) {
          setReviews(revPage.items);
          setReviewsCursor(revPage.nextCursor);
          setHasMoreReviews(revPage.hasMore);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [slug, products, isAdmin, legalSettings.analyticsConsentRequired]);

  const gallery = useMemo(() => {
    if (!product) return [];
    const list = [
      { url: product.mainImageUrl, alt: product.name },
      ...(product.galleryImages ?? []).map((g) => ({
        url: g.url,
        alt: g.alt || product.name,
      })),
    ];
    return list.filter(
      (item, index, arr) =>
        item.url && arr.findIndex((x) => x.url === item.url) === index,
    );
  }, [product]);

  const smartRecs = useMemo(() => {
    if (!product) return [];
    const maxBudget =
      recMode === 'budget' ? Math.round(product.currentPrice * 1.15) : undefined;
    const items = recommendSimilarProducts(product, products, {
      maxBudget,
      preferredPlatform: recPlatform,
      limit: 6,
    });
    if (recMode === 'category') {
      return items
        .filter((item) => item.product.categorySlug === product.categorySlug)
        .slice(0, 3);
    }
    return items.slice(0, 3);
  }, [product, products, recMode, recPlatform]);

  if (loading) {
    return <ProductDetailSkeleton />;
  }

  if (!product) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-24 text-center">
        <h1 className="font-display text-3xl font-semibold text-[#111111] mb-3">
          Product not found
        </h1>
        <p className="text-sm text-[#5C5852] mb-6">
          This item may have been unpublished or moved.
        </p>
        <Link
          to="/products"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#111111] text-sm font-semibold text-white"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Browse All Products</span>
        </Link>
      </div>
    );
  }

  const offers = getNormalizedProductOffers(product);
  const lowestOfferPrice = Math.min(...offers.map((o) => o.currentPrice));
  const partner = getPartnerByPlatform(product.platform);
  const compliance = getPartnerComplianceMeta(partner, product.platform, legalSettings);
  const hasAnyAmazonOffer = offers.some(
    (o) => getPartnerComplianceMeta(getPartnerByPlatform(o.platform), o.platform, legalSettings).amazonStatement,
  );
  const lastUpdatedLabel =
    product.lastPriceVerifiedAt ||
    formatTimestamp(product.updatedAt) ||
    formatTimestamp(product.createdAt) ||
    'Catalog snapshot';

  const discount =
    product.discountPercent ??
    calculateDiscountPercent(product.currentPrice, product.originalPrice);
  const wishlisted = isInWishlist(product.id);
  const compared = compareIds.includes(product.id);
  const hasGenuineGlb = Boolean(product.modelUrl && product.modelUrl.trim().length > 0);

  const variantLabel =
    Object.entries(selectedVariants)
      .map(([k, v]) => `${k}: ${v}`)
      .join(' · ') || 'Standard';

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewComment.trim()) return;
    setReviewNotice('');
    try {
      await submitProductReview(product.id, reviewRating, reviewComment);
      setReviewComment('');
      setReviewNotice('Impression published.');
      const next = await fetchProductReviewsPage(product.id, 10, null);
      setReviews(next.items);
      setReviewsCursor(next.nextCursor);
      setHasMoreReviews(next.hasMore);
    } catch (err) {
      setReviewNotice(err instanceof Error ? err.message : 'Unable to post impression.');
    }
  };

  const handleLoadMoreReviews = async () => {
    if (!hasMoreReviews || loadingMoreReviews) return;
    setLoadingMoreReviews(true);
    try {
      const next = await fetchProductReviewsPage(product.id, 10, reviewsCursor);
      setReviews((prev) => [...prev, ...next.items]);
      setReviewsCursor(next.nextCursor);
      setHasMoreReviews(next.hasMore);
    } finally {
      setLoadingMoreReviews(false);
    }
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedNotice(true);
      setTimeout(() => setCopiedNotice(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const handleCreateQuickCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCollectionName.trim()) return;
    await createStyleCollection(newCollectionName, '', product.id);
    setNewCollectionName('');
  };

  const savedInCollections = userCollections.filter((c) => c.productIds.includes(product.id));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-12 text-[#111111]">
      <DisclosureStrip compact />

      <nav aria-label="Breadcrumb" className="text-xs text-[#5C5852] flex items-center gap-2">
        <Link to="/products" className="hover:text-[#111111]">
          Catalog
        </Link>
        <span aria-hidden="true">/</span>
        <Link to={`/categories/${product.categorySlug}`} className="hover:text-[#111111]">
          {product.categoryName || product.categorySlug}
        </Link>
        <span aria-hidden="true">/</span>
        <span className="text-[#111111] truncate">{product.name}</span>
      </nav>

      {/* Main Editorial Product Composition */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-7 space-y-4">
          {hasGenuineGlb && (
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#F3F0EA] border border-black/10 w-fit">
              <button
                type="button"
                onClick={() => setViewMode('photos')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  viewMode === 'photos'
                    ? 'bg-white text-[#111111] shadow-sm'
                    : 'text-[#5C5852]'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>Photography</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('glb')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  viewMode === 'glb'
                    ? 'bg-white text-[#111111] shadow-sm'
                    : 'text-[#5C5852]'
                }`}
              >
                <Box className="w-3.5 h-3.5" />
                <span>Interactive 3D Model</span>
              </button>
            </div>
          )}

          {hasGenuineGlb && viewMode === 'glb' && product.modelUrl ? (
            <GlbModelViewer modelUrl={product.modelUrl} productName={product.name} />
          ) : (
            <ProductPerspectiveStage
              images={gallery}
              title={product.name}
              aspectClass="aspect-[4/3]"
            />
          )}
        </div>

        {/* Sticky Purchase Module */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 rounded-xl bg-white border border-black/10 p-6 sm:p-8 space-y-5">
          <div>
            <p className="text-xs font-medium text-[#5C5852] mb-2">
              <span className="text-[#FF5532] font-semibold">{product.platform}</span>
              {product.brand ? ` · ${product.brand}` : ''}
              {product.categoryName ? ` · ${product.categoryName}` : ''}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#111111] leading-tight">
              {product.name}
            </h1>
            {reviews.length > 0 && (
              <p className="text-xs text-[#5C5852] mt-2 flex items-center gap-1.5">
                <Star className="w-3.5 h-3.5 text-[#FF5532] fill-current" />
                <span className="text-[#111111] font-medium tabular-nums">
                  {(
                    reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
                  ).toFixed(1)}
                </span>
                <span>({reviews.length} member impression{reviews.length === 1 ? '' : 's'})</span>
              </p>
            )}
          </div>

          <div className="pt-4 border-t border-black/10">
            <div className="flex items-baseline gap-3">
              <span className="text-3xl font-mono font-semibold text-[#111111] tabular-nums">
                {formatINR(product.currentPrice)}
              </span>
              {product.originalPrice && product.originalPrice > product.currentPrice && (
                <span className="text-sm font-mono text-[#78746E] line-through tabular-nums">
                  {formatINR(product.originalPrice)}
                </span>
              )}
              {discount > 0 && (
                <span className="text-sm font-mono font-semibold text-[#FF5532] tabular-nums">
                  {discount}% off
                </span>
              )}
            </div>
            <p className="text-xs text-[#5C5852] mt-1">
              {compliance.disclosureLabel} · Last verified: {lastUpdatedLabel}
            </p>
            {hasAnyAmazonOffer && (
              <p className="text-xs font-semibold text-[#111111] mt-2">
                {compliance.amazonStatement ||
                  legalSettings.amazonRequiredStatement ||
                  'As an Amazon Associate I earn from qualifying purchases.'}
              </p>
            )}
          </div>

          {(product.variants ?? []).map((variant) => (
            <div key={variant.name} className="space-y-2">
              <p className="text-xs font-medium text-[#5C5852]">
                {variant.name}:{' '}
                <span className="text-[#111111]">{selectedVariants[variant.name]}</span>
              </p>
              <div className="flex flex-wrap gap-2">
                {variant.options.map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() =>
                      setSelectedVariants((prev) => ({
                        ...prev,
                        [variant.name]: option,
                      }))
                    }
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      selectedVariants[variant.name] === option
                        ? 'bg-[#111111] border-[#111111] text-white'
                        : 'bg-[#FAF8F5] border-black/10 text-[#5C5852] hover:text-[#111111]'
                    }`}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </div>
          ))}

          <div className="space-y-2.5 pt-2">
            <a
              href={validateSafeHref(product.affiliateUrl)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() =>
                void recordAffiliateClick(
                  product,
                  'product-detail',
                  legalSettings.analyticsConsentRequired,
                )
              }
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-lg bg-[#FF5532] hover:bg-[#E24322] text-sm font-semibold text-white transition-colors"
            >
              <span>{compliance.ctaLabel}</span>
              <ExternalLink className="w-4 h-4" />
            </a>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => void addToCart(product.id, variantLabel)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-[#F3F0EA] hover:bg-[#E7E2D8] border border-black/10 text-xs font-medium text-[#111111]"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>Shortlist</span>
              </button>

              <button
                type="button"
                onClick={() => void toggleWishlist(product.id)}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border text-xs font-medium transition-colors ${
                  wishlisted
                    ? 'bg-[#FF5532]/10 border-[#FF5532]/40 text-[#FF5532]'
                    : 'bg-[#F3F0EA] border-black/10 text-[#111111]'
                }`}
              >
                <Heart className={`w-3.5 h-3.5 ${wishlisted ? 'fill-current' : ''}`} />
                <span>Wishlist</span>
              </button>

              <button
                type="button"
                onClick={() => toggleCompare(product.id)}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border text-xs font-medium transition-colors ${
                  compared
                    ? 'bg-[#111111] border-[#111111] text-white'
                    : 'bg-[#F3F0EA] border-black/10 text-[#111111]'
                }`}
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>Compare</span>
              </button>
            </div>

            {/* Save to Personal Style Collection */}
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setCollectionMenuOpen((prev) => !prev)}
                className="w-full inline-flex items-center justify-between px-3.5 py-2 rounded-lg bg-[#FAF8F5] hover:bg-[#F3F0EA] border border-black/10 text-xs font-medium text-[#111111] transition-colors"
              >
                <span className="inline-flex items-center gap-1.5">
                  <BookmarkPlus className="w-3.5 h-3.5 text-[#FF5532]" />
                  <span>
                    {savedInCollections.length > 0
                      ? `Saved in ${savedInCollections.length} collection${savedInCollections.length === 1 ? '' : 's'}`
                      : 'Save to Style Collection'}
                  </span>
                </span>
                <span className="text-[11px] text-[#78746E]">
                  {collectionMenuOpen ? 'Close' : 'Manage'}
                </span>
              </button>

              {collectionMenuOpen && (
                <div className="mt-2 p-3.5 rounded-lg bg-[#FAF8F5] border border-black/10 space-y-3">
                  {userCollections.length > 0 && (
                    <div className="space-y-1.5 max-h-36 overflow-y-auto">
                      {userCollections.map((col) => {
                        const included = col.productIds.includes(product.id);
                        return (
                          <button
                            key={col.id}
                            type="button"
                            onClick={() => void toggleProductInStyleCollection(col.id, product.id)}
                            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded bg-white border border-black/10 text-xs hover:border-[#FF5532] transition-colors"
                          >
                            <span className="truncate font-medium text-[#111111]">{col.name}</span>
                            <span
                              className={`inline-flex items-center gap-1 text-[11px] font-mono ${
                                included ? 'text-[#FF5532]' : 'text-[#78746E]'
                              }`}
                            >
                              {included && <Check className="w-3 h-3" />}
                              {included ? 'Saved' : 'Add'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <form onSubmit={handleCreateQuickCollection} className="flex gap-2">
                    <input
                      type="text"
                      value={newCollectionName}
                      onChange={(e) => setNewCollectionName(e.target.value)}
                      placeholder="New collection name..."
                      className="flex-1 px-2.5 py-1.5 rounded bg-white border border-black/15 text-xs text-[#111111]"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#111111] text-white text-xs font-medium"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Create</span>
                    </button>
                  </form>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => void handleShare()}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs text-[#5C5852] hover:text-[#111111]"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>{copiedNotice ? 'Product link copied' : 'Share product link'}</span>
            </button>
          </div>

          <div className="space-y-2 pt-3 border-t border-black/10 text-[11px] text-[#5C5852] leading-relaxed">
            <p>{legalSettings.productPriceNotice || PRODUCT_PRICE_DISCLAIMER}</p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link to="/affiliate-disclosure" className="underline text-[#111111]">
                Affiliate Disclosure
              </Link>
              <Link to="/purchases-shipping-returns" className="underline text-[#111111]">
                Shipping &amp; Returns Info
              </Link>
              <Link to="/contact" className="underline text-[#5C5852] hover:text-[#111111]">
                Report Broken Link / Info
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Cross-Retailer Price & Link Comparison */}
      <section className="rounded-xl bg-white border border-black/10 p-6 sm:p-8 space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <p className="text-xs font-mono uppercase tracking-[0.18em] text-[#FF5532] mb-1">
              Multi-Store Availability
            </p>
            <h2 className="font-display text-2xl font-semibold text-[#111111]">
              Compare Available Retailers ({offers.length})
            </h2>
          </div>
          <p className="text-xs text-[#5C5852]">
            Price snapshot verified {lastUpdatedLabel} · Confirm live price &amp; seller terms on checkout.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {offers.map((offer, idx) => {
            const offerPartner = getPartnerByPlatform(offer.platform);
            const offerMeta = getPartnerComplianceMeta(
              offerPartner,
              offer.platform,
              legalSettings,
            );
            const offerDiscount = calculateDiscountPercent(
              offer.currentPrice,
              offer.originalPrice,
            );
            const isLowest = offers.length > 1 && offer.currentPrice === lowestOfferPrice;

            return (
              <div
                key={`${offer.platform}-${idx}`}
                className={`rounded-xl p-5 border flex flex-col justify-between gap-4 ${
                  isLowest
                    ? 'bg-[#FAF8F5] border-[#FF5532]/50'
                    : 'bg-[#FAF8F5] border-black/10'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-base font-semibold text-[#111111]">
                      {offer.platform}
                    </span>
                    {isLowest && (
                      <span className="text-[11px] font-mono font-semibold text-[#FF5532] uppercase tracking-wider">
                        Lowest Snapshot
                      </span>
                    )}
                  </div>

                  <div className="flex items-baseline gap-2.5">
                    <span className="text-xl font-mono font-semibold text-[#111111] tabular-nums">
                      {formatINR(offer.currentPrice)}
                    </span>
                    {offer.originalPrice && offer.originalPrice > offer.currentPrice && (
                      <span className="text-xs font-mono text-[#78746E] line-through tabular-nums">
                        {formatINR(offer.originalPrice)}
                      </span>
                    )}
                    {offerDiscount > 0 && (
                      <span className="text-xs font-mono font-semibold text-[#FF5532] tabular-nums">
                        {offerDiscount}% off
                      </span>
                    )}
                  </div>

                  {offer.note && (
                    <p className="text-xs text-[#5C5852]">{offer.note}</p>
                  )}

                  <p className="text-[11px] text-[#78746E]">
                    {offerMeta.disclosureLabel}
                    {offerMeta.amazonStatement ? ` · ${offerMeta.amazonStatement}` : ''}
                  </p>
                </div>

                <a
                  href={validateSafeHref(offer.affiliateUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    void recordAffiliateClick(
                      { ...product, platform: offer.platform, affiliateUrl: offer.affiliateUrl },
                      'cross-retailer-compare',
                      legalSettings.analyticsConsentRequired,
                    )
                  }
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#111111] hover:bg-[#FF5532] text-xs font-semibold text-white transition-colors"
                >
                  <span>{offerMeta.ctaLabel}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            );
          })}
        </div>
      </section>

      {/* Description & Technical Specifications */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 rounded-xl bg-white border border-black/10 p-6 sm:p-8 space-y-4">
          <h2 className="font-display text-2xl font-semibold text-[#111111]">
            Product Overview
          </h2>
          <p className="text-sm text-[#5C5852] leading-relaxed whitespace-pre-line">
            {product.description}
          </p>
        </div>

        <div className="lg:col-span-5 rounded-xl bg-white border border-black/10 p-6 sm:p-8">
          <h2 className="font-display text-2xl font-semibold text-[#111111] mb-4">
            Specifications
          </h2>
          {product.specifications && product.specifications.length > 0 ? (
            <dl className="divide-y divide-black/10 text-sm">
              {product.specifications.map((spec) => (
                <div key={spec.label} className="py-3 flex justify-between gap-4">
                  <dt className="text-[#5C5852]">{spec.label}</dt>
                  <dd className="text-[#111111] font-medium text-right">{spec.value}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-sm text-[#5C5852]">
              Detailed specifications are available on the destination retailer listing.
            </p>
          )}
        </div>
      </div>

      {/* Community Impressions */}
      <section className="rounded-xl bg-white border border-black/10 p-6 sm:p-8 space-y-6">
        <h2 className="font-display text-2xl font-semibold text-[#111111]">
          Member Impressions ({reviews.length})
        </h2>

        {user ? (
          <form onSubmit={handleReviewSubmit} className="space-y-3 max-w-xl">
            <div className="flex items-center gap-3">
              <label htmlFor="rev-rating" className="text-xs font-medium text-[#5C5852]">
                Rating:
              </label>
              <select
                id="rev-rating"
                value={reviewRating}
                onChange={(e) => setReviewRating(Number(e.target.value))}
                className="px-3 py-1.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-xs text-[#111111]"
              >
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {n} Stars
                  </option>
                ))}
              </select>
            </div>
            <textarea
              rows={3}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="Share your honest perspective on build quality or sizing..."
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111] placeholder:text-[#78746E]"
            />
            <button
              type="submit"
              className="px-5 py-2.5 rounded-lg bg-[#111111] hover:bg-[#FF5532] text-xs font-semibold text-white transition-colors"
            >
              Submit Impression
            </button>
            {reviewNotice && <p className="text-xs text-[#FF5532]">{reviewNotice}</p>}
          </form>
        ) : (
          <p className="text-xs text-[#5C5852]">
            <Link to="/login" className="text-[#FF5532] font-medium hover:underline">
              Sign in
            </Link>{' '}
            to share an impression on this product.
          </p>
        )}

        {reviews.length > 0 && (
          <div className="divide-y divide-black/10">
            {reviews.map((rev) => (
              <div key={rev.id} className="py-4">
                <p className="text-xs text-[#5C5852] mb-1">
                  <span className="text-[#111111] font-semibold">{rev.userName}</span> ·{' '}
                  {rev.rating} / 5 ★
                </p>
                <p className="text-sm text-[#3B3834]">{rev.comment}</p>
              </div>
            ))}
          </div>
        )}

        {hasMoreReviews && (
          <div>
            <button
              type="button"
              disabled={loadingMoreReviews}
              onClick={() => void handleLoadMoreReviews()}
              className="px-4 py-2 rounded-lg bg-[#F3F0EA] hover:bg-[#E7E2D8] text-xs font-semibold text-[#111111] transition-colors disabled:opacity-60"
            >
              {loadingMoreReviews ? 'Loading impressions...' : 'Load more impressions'}
            </button>
          </div>
        )}
      </section>

      {/* Smart Similar Recommendations */}
      <section className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-black/10 pb-4">
          <div>
            <p className="text-xs font-mono uppercase tracking-[0.18em] text-[#FF5532] flex items-center gap-1.5 mb-1">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Smart Recommendations</span>
            </p>
            <h2 className="font-display text-2xl font-semibold text-[#111111]">
              Similar &amp; Complementary Discoveries
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'best', label: 'Best Match' },
                { id: 'budget', label: 'Within Budget' },
                { id: 'category', label: 'Same Category' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRecMode(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  recMode === opt.id
                    ? 'bg-[#111111] border-[#111111] text-white'
                    : 'bg-white border-black/10 text-[#5C5852] hover:text-[#111111]'
                }`}
              >
                {opt.label}
              </button>
            ))}

            <select
              value={recPlatform}
              onChange={(e) => setRecPlatform(e.target.value as ShoppingPlatform | 'all')}
              aria-label="Filter recommendations by store"
              className="px-3 py-1.5 rounded-lg bg-white border border-black/10 text-xs text-[#111111]"
            >
              <option value="all">Any Store</option>
              <option value="Amazon">Amazon</option>
              <option value="Flipkart">Flipkart</option>
              <option value="Meesho">Meesho</option>
            </select>
          </div>
        </div>

        {smartRecs.length === 0 ? (
          <p className="text-sm text-[#5C5852] py-4">
            No matching recommendations under those filters. Try switching back to Best Match.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
            {smartRecs.map(({ product: item, reasons }) => (
              <div key={item.id} className="space-y-2">
                <p className="text-[11px] font-mono text-[#5C5852] truncate px-1">
                  Match: {reasons.join(' · ') || 'Curated similarity'}
                </p>
                <ProductCard product={item} />
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

