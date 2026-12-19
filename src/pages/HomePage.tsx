import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowRight,
  ArrowUpRight,
  Search,
  ShoppingBag,
} from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { DisclosureStrip } from '../components/compliance/DisclosureStrip';
import { ProductPerspectiveStage } from '../components/editorial/ProductPerspectiveStage';
import { ProductRibbon } from '../components/editorial/ProductRibbon';
import {
  HeroStageSkeleton,
  ProductCardSkeleton,
} from '../components/ui/EditorialSkeletons';
import { SafeImage } from '../components/ui/SafeImage';
import { useStore } from '../contexts/StoreContext';
import { recordAffiliateClick, recordProductClick } from '../services/firestoreService';
import type { ShoppingPlatform } from '../types';
import {
  calculateDiscountPercent,
  filterAndSortProducts,
  formatINR,
  validateSafeHref,
} from '../utils/catalog';
import { getPartnerComplianceMeta } from '../utils/compliance';

gsap.registerPlugin(ScrollTrigger);

export function HomePage() {
  const navigate = useNavigate();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const {
    loading,
    products,
    categories,
    collections,
    banners,
    settings,
    legalSettings,
    getPartnerByPlatform,
    cartItems,
    setCartDrawerOpen,
  } = useStore();

  const [heroSearch, setHeroSearch] = useState('');
  const [spotlightIndex, setSpotlightIndex] = useState(0);
  const [activeCategorySlug, setActiveCategorySlug] = useState<string>(
    categories[0]?.slug || 'electronics',
  );
  const [discoveryQuery, setDiscoveryQuery] = useState('');
  const [discoveryPlatform, setDiscoveryPlatform] = useState<ShoppingPlatform | 'ALL'>('ALL');

  const featuredProducts = useMemo(() => {
    const f = filterAndSortProducts(products, { onlyFeatured: true, sortBy: 'featured' });
    return f.length > 0 ? f : products.slice(0, 4);
  }, [products]);

  const bestSellingProducts = useMemo(
    () => filterAndSortProducts(products, { sortBy: 'popular' }).slice(0, 6),
    [products],
  );

  const fashionProducts = useMemo(
    () =>
      products.filter((p) =>
        ['womens-fashion', 'mens-fashion', 'footwear', 'accessories'].includes(
          p.categorySlug,
        ),
      ),
    [products],
  );

  const specialOffers = useMemo(
    () =>
      [...products]
        .filter((p) => (p.discountPercent ?? calculateDiscountPercent(p.currentPrice, p.originalPrice)) > 0)
        .sort(
          (a, b) =>
            (b.discountPercent ?? calculateDiscountPercent(b.currentPrice, b.originalPrice)) -
            (a.discountPercent ?? calculateDiscountPercent(a.currentPrice, a.originalPrice)),
        )
        .slice(0, 3),
    [products],
  );

  const discoveryResults = useMemo(
    () =>
      filterAndSortProducts(products, {
        search: discoveryQuery,
        platform: discoveryPlatform,
        sortBy: 'newest',
      }).slice(0, 4),
    [products, discoveryQuery, discoveryPlatform],
  );

  const activeCategory =
    categories.find((c) => c.slug === activeCategorySlug) || categories[0];

  const spotlightProduct =
    featuredProducts[spotlightIndex % Math.max(1, featuredProducts.length)] || products[0];

  const activeBanner = banners[0];
  const cartCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);

  useEffect(() => {
    if (categories.length > 0 && !categories.some((c) => c.slug === activeCategorySlug)) {
      setActiveCategorySlug(categories[0].slug);
    }
  }, [categories, activeCategorySlug]);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || !rootRef.current) return;

    const ctx = gsap.context(() => {
      gsap.from('.hero-entrance', {
        y: 22,
        opacity: 0,
        duration: 0.75,
        stagger: 0.09,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });

      gsap.utils.toArray<HTMLElement>('.parallax-slow').forEach((el) => {
        gsap.to(el, {
          yPercent: -3,
          ease: 'none',
          scrollTrigger: {
            trigger: el,
            start: 'top bottom',
            end: 'bottom top',
            scrub: true,
          },
        });
      });

      gsap.utils.toArray<HTMLElement>('.parallax-fast').forEach((el) => {
        gsap.to(el, {
          yPercent: 3,
          ease: 'none',
          scrollTrigger: {
            trigger: el,
            start: 'top bottom',
            end: 'bottom top',
            scrub: true,
          },
        });
      });
    }, rootRef);

    return () => ctx.revert();
  }, [products.length]);

  const heroImages = useMemo(() => {
    if (!spotlightProduct) return [];
    const list = [
      { url: spotlightProduct.mainImageUrl, alt: spotlightProduct.name },
      ...(spotlightProduct.galleryImages || []).map((g) => ({
        url: g.url,
        alt: g.alt || spotlightProduct.name,
      })),
    ];
    return list.filter((img, idx, arr) => img.url && arr.findIndex((x) => x.url === img.url) === idx);
  }, [spotlightProduct]);

  const platformMetrics = useMemo(() => {
    const platforms: ShoppingPlatform[] = ['Meesho', 'Amazon', 'Flipkart'];
    return platforms.map((platform) => {
      const items = products.filter((p) => p.platform === platform);
      const minPrice = items.length > 0 ? Math.min(...items.map((i) => i.currentPrice)) : 0;
      const maxDiscount =
        items.length > 0
          ? Math.max(
              ...items.map(
                (i) =>
                  i.discountPercent ??
                  calculateDiscountPercent(i.currentPrice, i.originalPrice),
              ),
            )
          : 0;
      return {
        platform,
        count: items.length,
        minPrice,
        maxDiscount,
      };
    });
  }, [products]);

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = heroSearch.trim();
    navigate(q ? `/products?q=${encodeURIComponent(q)}` : '/products');
  };

  return (
    <div ref={rootRef} className="bg-[#FAF8F5] text-[#111111]">
      {/* Section 2: Large Editorial Shopping Hero */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-12 pb-16 lg:pt-16 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <p className="hero-entrance text-xs font-medium tracking-wide text-[#5C5852]">
              Amazon India · Flipkart · Partner Retailers · Affiliate Product Discovery
            </p>
            <h1 className="hero-entrance font-display text-4xl sm:text-5xl lg:text-[3.75rem] font-semibold text-[#111111] leading-[1.06] tracking-tight text-balance">
              {settings.heroTitle}
            </h1>
            <p className="hero-entrance text-base text-[#5C5852] leading-relaxed max-w-xl">
              {settings.heroSubtitle}
            </p>

            {/* Immediate search & primary actions in first navigation viewport */}
            <form
              onSubmit={handleHeroSearch}
              className="hero-entrance flex items-center gap-2 max-w-lg pt-1"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#78746E] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={heroSearch}
                  onChange={(e) => setHeroSearch(e.target.value)}
                  placeholder="Search products, brands..."
                  aria-label="Search curated products"
                  className="w-full pl-10 pr-4 py-3 rounded-lg bg-white border border-black/15 text-sm text-[#111111] placeholder:text-[#78746E] focus:outline-none focus:border-[#FF5532]"
                />
              </div>
              <button
                type="submit"
                className="px-5 py-3 rounded-lg bg-[#FF5532] hover:bg-[#E24322] text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0"
              >
                Explore
              </button>
            </form>

            <div className="hero-entrance flex flex-wrap items-center gap-3 pt-1">
              <Link
                to="/explore"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#111111] hover:bg-[#2A2927] text-xs font-semibold text-white transition-colors whitespace-nowrap"
              >
                <span>Open Lookbook</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <Link
                to="/style-finder"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#F3F0EA] hover:bg-[#E7E2D8] border border-black/10 text-xs font-medium text-[#111111] transition-colors whitespace-nowrap"
              >
                <span>Style Finder</span>
              </Link>
              <Link
                to="/products"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#F3F0EA] hover:bg-[#E7E2D8] border border-black/10 text-xs font-medium text-[#111111] transition-colors whitespace-nowrap"
              >
                <span>Full Catalog</span>
              </Link>
              <button
                type="button"
                onClick={() => setCartDrawerOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white hover:bg-[#F3F0EA] border border-black/10 text-xs font-medium text-[#111111] transition-colors whitespace-nowrap"
              >
                <ShoppingBag className="w-3.5 h-3.5 text-[#FF5532]" />
                <span>Shortlist</span>
                <span className="font-mono text-[#5C5852] tabular-nums">
                  ({cartCount})
                </span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 hero-entrance">
            {loading && !spotlightProduct ? (
              <HeroStageSkeleton />
            ) : (
              spotlightProduct && (
                <ProductPerspectiveStage
                  images={heroImages}
                  title={spotlightProduct.name}
                  subtitle={`${spotlightProduct.platform} · ${formatINR(spotlightProduct.currentPrice)}`}
                  aspectClass="aspect-[4/3]"
                />
              )
            )}
          </div>
        </div>

        <div className="mt-10 hero-entrance">
          <DisclosureStrip />
        </div>
      </section>

      {/* Section 3: Animated Featured Product Showcase (Deep Black Contrast Band) */}
      {featuredProducts.length > 0 && spotlightProduct && (
        <section className="bg-[#111111] text-[#FAF8F5] py-16 lg:py-24">
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 border-b border-white/15 mb-10">
              <div>
                <p className="text-xs font-medium text-[#FF5532] mb-2">
                  01. Featured Showcase
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-semibold text-white text-balance">
                  Curated signature editions in motion.
                </h2>
              </div>
              <div className="flex flex-wrap gap-2">
                {featuredProducts.slice(0, 4).map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSpotlightIndex(idx)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      idx === spotlightIndex % featuredProducts.length
                        ? 'bg-[#FF5532] text-white'
                        : 'bg-white/10 text-white/75 hover:bg-white/15 hover:text-white'
                    }`}
                  >
                    {item.brand || item.categoryName || item.platform}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <div className="lg:col-span-7">
                <ProductPerspectiveStage
                  images={[
                    { url: spotlightProduct.mainImageUrl, alt: spotlightProduct.name },
                    ...(spotlightProduct.galleryImages || []).map((g) => ({
                      url: g.url,
                      alt: g.alt || spotlightProduct.name,
                    })),
                  ]}
                  title={spotlightProduct.name}
                  aspectClass="aspect-[16/11]"
                  darkSurface
                />
              </div>

              <div className="lg:col-span-5 space-y-5">
                <p className="text-xs font-medium text-white/70">
                  {spotlightProduct.platform} · {spotlightProduct.brand} ·{' '}
                  {spotlightProduct.categoryName}
                </p>
                <h3 className="font-display text-2xl sm:text-3xl font-semibold text-white leading-tight">
                  {spotlightProduct.name}
                </h3>
                <p className="text-sm text-white/75 leading-relaxed">
                  {spotlightProduct.description}
                </p>

                <div className="flex items-baseline gap-3 pt-2">
                  <span className="text-3xl font-mono font-semibold text-white tabular-nums">
                    {formatINR(spotlightProduct.currentPrice)}
                  </span>
                  {spotlightProduct.originalPrice &&
                    spotlightProduct.originalPrice > spotlightProduct.currentPrice && (
                      <span className="text-sm font-mono text-white/50 line-through tabular-nums">
                        {formatINR(spotlightProduct.originalPrice)}
                      </span>
                    )}
                </div>

                {spotlightProduct.specifications &&
                  spotlightProduct.specifications.length > 0 && (
                    <dl className="grid grid-cols-2 gap-3 pt-3 border-t border-white/15 text-xs">
                      {spotlightProduct.specifications.slice(0, 4).map((spec) => (
                        <div key={spec.label}>
                          <dt className="text-white/55">{spec.label}</dt>
                          <dd className="text-white font-medium mt-0.5">{spec.value}</dd>
                        </div>
                      ))}
                    </dl>
                  )}

                <div className="flex flex-wrap gap-3 pt-3">
                  <a
                    href={validateSafeHref(spotlightProduct.affiliateUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() =>
                      void recordAffiliateClick(
                        spotlightProduct,
                        'home-spotlight',
                        legalSettings.analyticsConsentRequired,
                      )
                    }
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#FF5532] hover:bg-[#E24322] text-xs font-semibold text-white transition-colors whitespace-nowrap"
                  >
                    <span>
                      {
                        getPartnerComplianceMeta(
                          getPartnerByPlatform(spotlightProduct.platform),
                          spotlightProduct.platform,
                          legalSettings,
                        ).ctaLabel
                      }
                    </span>
                    <ArrowUpRight className="w-4 h-4" />
                  </a>
                  <Link
                    to={`/products/${spotlightProduct.slug}`}
                    onClick={() =>
                      void recordProductClick(
                        spotlightProduct,
                        legalSettings.analyticsConsentRequired,
                      )
                    }
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                  >
                    <span>Inspect Details</span>
                  </Link>
                </div>
                <p className="text-[11px] text-white/60 leading-relaxed pt-1">
                  {
                    getPartnerComplianceMeta(
                      getPartnerByPlatform(spotlightProduct.platform),
                      spotlightProduct.platform,
                      legalSettings,
                    ).disclosureLabel
                  }{' '}
                  · Prices and availability may change on {spotlightProduct.platform}.
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Section 4: Continuous Horizontal Product-Image Ribbon */}
      <section className="py-12 border-b border-black/10 bg-[#FAF8F5]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 mb-5 flex items-baseline justify-between">
          <p className="text-xs font-medium text-[#5C5852]">
            02. Continuous Catalog Stream · Hover to pause
          </p>
          <Link
            to="/products"
            className="text-xs font-semibold text-[#111111] hover:text-[#FF5532] inline-flex items-center gap-1"
          >
            <span>View All</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
        <ProductRibbon products={products} direction="left" />
      </section>

      {/* Section 5: Trending Product Collections */}
      {collections.length > 0 && (
        <section className="bg-[#F3F0EA] py-16 lg:py-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
              <div>
                <p className="text-xs font-medium text-[#FF5532] mb-1.5">
                  03. Trending Collections
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#111111]">
                  Seasonal edits & curated sets.
                </h2>
              </div>
              <Link
                to="/collections"
                className="text-sm font-semibold text-[#111111] hover:text-[#FF5532] inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <span>All collections</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {collections.slice(0, 4).map((col, idx) => (
                <Link
                  key={col.id}
                  to={`/collections/${col.slug}`}
                  className="group rounded-xl bg-white border border-black/10 overflow-hidden grid grid-cols-1 sm:grid-cols-12 items-stretch hover:border-black/25 transition-colors"
                >
                  <div
                    className={`sm:col-span-5 bg-[#EDE9E0] overflow-hidden min-h-[200px] ${
                      idx % 2 === 1 ? 'sm:order-2' : ''
                    }`}
                  >
                    <SafeImage
                      src={col.imageUrl}
                      alt={col.name}
                      fallbackTitle={col.name}
                      className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                    />
                  </div>
                  <div className="sm:col-span-7 p-6 sm:p-8 flex flex-col justify-center">
                    <p className="text-xs font-mono text-[#5C5852] tabular-nums mb-2">
                      {col.productIds.length} curated items
                    </p>
                    <h3 className="font-display text-2xl font-semibold text-[#111111] group-hover:text-[#FF5532] transition-colors mb-2">
                      {col.name}
                    </h3>
                    <p className="text-sm text-[#5C5852] line-clamp-2 mb-4">
                      {col.description}
                    </p>
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#111111]">
                      <span>Open Collection</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Section 6: Interactive Category Sections */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16 lg:py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-xs font-medium text-[#FF5532] mb-1.5">
              04. Interactive Categories
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#111111]">
              Explore by discipline.
            </h2>
          </div>
          <Link
            to="/categories"
            className="text-sm font-semibold text-[#111111] hover:text-[#FF5532] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <span>
              {loading && categories.length === 0
                ? 'All categories'
                : `All ${categories.length} categories`}
            </span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-5 divide-y divide-black/10 border-y border-black/10">
            {categories.slice(0, 7).map((cat) => {
              const count = products.filter((p) => p.categorySlug === cat.slug).length;
              const isSelected = activeCategory?.slug === cat.slug;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onMouseEnter={() => setActiveCategorySlug(cat.slug)}
                  onClick={() => setActiveCategorySlug(cat.slug)}
                  className={`w-full py-3.5 px-3 text-left flex items-center justify-between gap-4 transition-colors ${
                    isSelected
                      ? 'bg-[#F3F0EA] text-[#111111]'
                      : 'hover:bg-[#F3F0EA]/60 text-[#5C5852]'
                  }`}
                >
                  <span
                    className={`font-display text-lg font-medium ${
                      isSelected ? 'text-[#111111]' : ''
                    }`}
                  >
                    {cat.name}
                  </span>
                  <span className="text-xs font-mono tabular-nums text-[#78746E]">
                    {count} {count === 1 ? 'item' : 'items'}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-7">
            {activeCategory && (
              <div className="h-full rounded-xl bg-[#F3F0EA] border border-black/10 overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch">
                <div className="md:col-span-7 bg-[#EDE9E0] min-h-[260px]">
                  <SafeImage
                    src={activeCategory.imageUrl || activeCategory.thumbnailUrl}
                    alt={activeCategory.name}
                    fallbackTitle={activeCategory.name}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="md:col-span-5 p-6 flex flex-col justify-between bg-white">
                  <div>
                    <p className="text-xs font-medium text-[#FF5532] mb-2">
                      Selected Department
                    </p>
                    <h3 className="font-display text-2xl font-semibold text-[#111111] mb-3">
                      {activeCategory.name}
                    </h3>
                    <p className="text-sm text-[#5C5852] leading-relaxed">
                      {activeCategory.description}
                    </p>
                  </div>

                  <Link
                    to={`/categories/${activeCategory.slug}`}
                    className="mt-6 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#111111] hover:bg-[#FF5532] text-xs font-semibold text-white transition-colors whitespace-nowrap"
                  >
                    <span>Browse {activeCategory.name}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Section 7: Best-Selling Products */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-black/10 mb-8">
          <div>
            <p className="text-xs font-medium text-[#FF5532] mb-1.5">
              05. Most Discovered
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#111111]">
              Best-selling objects across partners.
            </h2>
          </div>
          <Link
            to="/products?sort=popular"
            className="text-sm font-semibold text-[#111111] hover:text-[#FF5532] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <span>Explore full ranking</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
          {loading && bestSellingProducts.length === 0
            ? Array.from({ length: 6 }).map((_, idx) => <ProductCardSkeleton key={idx} />)
            : bestSellingProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
        </div>
      </section>

      {/* Section 8: Shopping Platform Comparison (Deep Black Contrast Section) */}
      <section className="bg-[#111111] text-[#FAF8F5] py-16 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs font-medium text-[#FF5532] mb-1.5">
                06. Platform Comparison
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold text-white text-balance">
                Compare listed prices across three storefronts.
              </h2>
            </div>
            <Link
              to="/compare"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FF5532] hover:bg-[#E24322] text-xs font-semibold text-white transition-colors whitespace-nowrap"
            >
              <span>Open Side-by-Side Comparison</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {platformMetrics.map((m) => (
              <div
                key={m.platform}
                className="rounded-xl bg-[#1A1A1A] border border-white/10 p-6 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="font-display text-2xl font-semibold text-white">
                      {m.platform}
                    </h3>
                    <span className="text-xs font-mono text-white/65 tabular-nums">
                      {loading && products.length === 0 ? 'Syncing' : `${m.count} curated items`}
                    </span>
                  </div>
                  <dl className="space-y-3 text-sm border-t border-white/10 pt-4">
                    <div className="flex items-center justify-between">
                      <dt className="text-white/60">Starting from</dt>
                      <dd className="font-mono font-semibold text-white tabular-nums">
                        {m.minPrice > 0 ? formatINR(m.minPrice) : '—'}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-white/60">Top listed markdown</dt>
                      <dd className="font-mono font-semibold text-[#FF5532] tabular-nums">
                        {m.maxDiscount > 0 ? `Up to ${m.maxDiscount}% off` : 'Standard'}
                      </dd>
                    </div>
                  </dl>
                </div>

                <Link
                  to={`/products?platform=${m.platform}`}
                  className="mt-6 inline-flex items-center gap-1.5 text-xs font-semibold text-white hover:text-[#FF5532] transition-colors"
                >
                  <span>Browse {m.platform} Picks</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 9: Special Offers & Editorial Campaign */}
      <section className="bg-[#F3F0EA] py-16 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
          <div>
            <p className="text-xs font-medium text-[#FF5532] mb-1.5">
              07. Special Offers
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#111111]">
              Partner markdown spotlights.
            </h2>
          </div>

          {activeBanner && (
            <div className="rounded-xl bg-white border border-black/10 overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
              <div className="lg:col-span-6 p-8 sm:p-10 flex flex-col justify-center">
                <p className="text-xs font-medium text-[#FF5532] mb-2">
                  {activeBanner.subtitle || 'Campaign Spotlight'}
                </p>
                <h3 className="font-display text-2xl sm:text-3xl font-semibold text-[#111111] mb-3 text-balance">
                  {activeBanner.title}
                </h3>
                <p className="text-sm text-[#5C5852] leading-relaxed mb-6">
                  {activeBanner.description}
                </p>
                <div>
                  <Link
                    to={validateSafeHref(activeBanner.destinationUrl)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#111111] hover:bg-[#FF5532] text-xs font-semibold text-white transition-colors whitespace-nowrap"
                  >
                    <span>{activeBanner.ctaLabel || 'Explore Offer'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
              <div className="lg:col-span-6 min-h-[240px] bg-[#EDE9E0]">
                <SafeImage
                  src={activeBanner.imageUrl}
                  alt={activeBanner.title}
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {specialOffers.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </div>
      </section>

      {/* Section 10: Featured Fashion Collection (Parallax Staggered Lookbook) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16 lg:py-24 overflow-x-clip">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-5 lg:sticky lg:top-24 pt-2 space-y-5">
            <p className="text-xs font-medium text-[#FF5532]">
              08. Fashion & Accessories Lookbook
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#111111] text-balance">
              Tailored silhouettes, horology, and technical footwear.
            </h2>
            <p className="text-sm text-[#5C5852] leading-relaxed">
              Structured wool layers, minimalist leather carry, and sculpted footwear photographed under neutral editorial lighting—curated from partner retailer catalogs.
            </p>
            <Link
              to="/explore"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#111111] hover:bg-[#FF5532] text-xs font-semibold text-white transition-colors whitespace-nowrap"
            >
              <span>Enter Motion Lookbook</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-6">
            {fashionProducts.slice(0, 4).map((product, idx) => (
              <div
                key={product.id}
                className={idx % 2 === 0 ? 'parallax-slow' : 'parallax-fast sm:mt-10'}
              >
                <ProductCard product={product} variant="editorial" />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 11: Interactive Product Discovery Section */}
      <section className="bg-[#F3F0EA] py-16 lg:py-20 border-t border-black/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
            <div>
              <p className="text-xs font-medium text-[#FF5532] mb-1.5">
                09. Latest Arrivals &amp; Quick Filter
              </p>
              <h2 className="font-display text-3xl font-semibold text-[#111111]">
                Newest additions across partner stores.
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-[#78746E] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={discoveryQuery}
                  onChange={(e) => setDiscoveryQuery(e.target.value)}
                  placeholder="Quick filter..."
                  aria-label="Quick discovery filter"
                  className="pl-9 pr-3 py-2 rounded-lg bg-white border border-black/15 text-xs text-[#111111] focus:outline-none focus:border-[#FF5532]"
                />
              </div>
              <div className="flex items-center gap-1 p-1 rounded-lg bg-white border border-black/10">
                {(['ALL', 'Meesho', 'Amazon', 'Flipkart'] as const).map((plat) => (
                  <button
                    key={plat}
                    type="button"
                    onClick={() => setDiscoveryPlatform(plat)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      discoveryPlatform === plat
                        ? 'bg-[#111111] text-white'
                        : 'text-[#5C5852] hover:text-[#111111]'
                    }`}
                  >
                    {plat === 'ALL' ? 'All' : plat}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {discoveryResults.length === 0 ? (
            <div className="rounded-xl bg-white border border-black/10 p-10 text-center">
              <p className="text-sm text-[#5C5852]">
                No objects match "{discoveryQuery}". Try another term or open the full catalog.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {discoveryResults.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
