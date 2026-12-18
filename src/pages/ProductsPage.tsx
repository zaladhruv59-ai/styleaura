import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { DisclosureStrip } from '../components/compliance/DisclosureStrip';
import { ProductCardSkeleton } from '../components/ui/EditorialSkeletons';
import { useStore } from '../contexts/StoreContext';
import type { ShoppingPlatform } from '../types';
import { filterAndSortProducts, type SortOption } from '../utils/catalog';
import { recommendPersonalizedProducts } from '../utils/recommendations';

const PAGE_SIZE = 9;

export function ProductsPage({ initialSearchFocus = false }: { initialSearchFocus?: boolean }) {
  const { loading, products, categories, wishlistIds, userCollections } = useStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [search, setSearch] = useState(searchParams.get('q') || '');
  const [categorySlug, setCategorySlug] = useState(
    searchParams.get('category') || 'all',
  );
  const [platform, setPlatform] = useState<ShoppingPlatform | 'ALL'>(
    (searchParams.get('platform') as ShoppingPlatform) || 'ALL',
  );
  const [brand, setBrand] = useState('ALL');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [minRating, setMinRating] = useState(0);
  const [sortBy, setSortBy] = useState<SortOption>(
    (searchParams.get('sort') as SortOption) || 'featured',
  );
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (initialSearchFocus) {
      searchInputRef.current?.focus();
    }
  }, [initialSearchFocus]);

  const brands = useMemo(() => {
    const set = new Set<string>();
    for (const p of products) {
      if (p.brand?.trim()) set.add(p.brand.trim());
    }
    return Array.from(set).sort();
  }, [products]);

  const filtered = useMemo(
    () =>
      filterAndSortProducts(products, {
        search,
        categorySlug,
        platform,
        brand,
        minPrice: minPrice ? Number(minPrice) : undefined,
        maxPrice: maxPrice ? Number(maxPrice) : undefined,
        minRating,
        sortBy,
      }),
    [products, search, categorySlug, platform, brand, minPrice, maxPrice, minRating, sortBy],
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const personalizedPicks = useMemo(
    () =>
      recommendPersonalizedProducts(products, wishlistIds, userCollections, {
        maxBudget: maxPrice ? Number(maxPrice) : undefined,
        preferredPlatform: platform === 'ALL' ? 'all' : platform,
        limit: 3,
      }),
    [products, wishlistIds, userCollections, maxPrice, platform],
  );

  const resetFilters = () => {
    setSearch('');
    setCategorySlug('all');
    setPlatform('ALL');
    setBrand('ALL');
    setMinPrice('');
    setMaxPrice('');
    setMinRating(0);
    setSortBy('featured');
    setPage(1);
    setSearchParams({});
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 text-[#111111]">
      <div className="mb-8">
        <p className="text-xs font-medium text-[#FF5532] mb-1.5">Catalog</p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#111111] mb-2">
          Curated Product Index
        </h1>
        <p className="text-sm text-[#5C5852]">
          Filter curated discoveries across Amazon India, Flipkart, and partner listings by department, price, and platform.
        </p>
      </div>

      <div className="mb-6">
        <DisclosureStrip />
      </div>

      {/* Filter Toolbar */}
      <div className="rounded-xl bg-white border border-black/10 p-5 mb-8 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-[#78746E] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              ref={searchInputRef}
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by product name, brand, or keyword..."
              aria-label="Search products"
              className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/10 text-sm text-[#111111] placeholder:text-[#78746E] focus:outline-none focus:border-[#FF5532]"
            />
          </div>

          <div className="md:col-span-3">
            <select
              value={categorySlug}
              onChange={(e) => {
                setCategorySlug(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by category"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/10 text-sm text-[#111111] focus:outline-none focus:border-[#FF5532]"
            >
              <option value="all">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={brand}
              onChange={(e) => {
                setBrand(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by brand"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/10 text-sm text-[#111111] focus:outline-none focus:border-[#FF5532]"
            >
              <option value="ALL">All Brands</option>
              {brands.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Sort products"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/10 text-sm text-[#111111] focus:outline-none focus:border-[#FF5532]"
            >
              <option value="featured">Featured</option>
              <option value="popular">Popular</option>
              <option value="newest">Latest</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-black/10">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-[#5C5852] inline-flex items-center gap-1.5 mr-1">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Platform:</span>
            </span>
            {(['ALL', 'Amazon', 'Flipkart', 'Meesho'] as const).map((plat) => (
              <button
                key={plat}
                type="button"
                onClick={() => {
                  setPlatform(plat);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                  platform === plat
                    ? 'bg-[#111111] border-[#111111] text-white'
                    : 'bg-[#FAF8F5] border-black/10 text-[#5C5852] hover:text-[#111111]'
                }`}
              >
                {plat === 'ALL' ? 'All Platforms' : plat}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 text-xs text-[#5C5852]">
              <input
                type="number"
                min={0}
                value={minPrice}
                onChange={(e) => {
                  setMinPrice(e.target.value);
                  setPage(1);
                }}
                placeholder="Min ₹"
                aria-label="Minimum price"
                className="w-24 px-2.5 py-1.5 rounded-lg bg-[#FAF8F5] border border-black/10 text-xs text-[#111111] font-mono"
              />
              <span>to</span>
              <input
                type="number"
                min={0}
                value={maxPrice}
                onChange={(e) => {
                  setMaxPrice(e.target.value);
                  setPage(1);
                }}
                placeholder="Max ₹"
                aria-label="Maximum price"
                className="w-24 px-2.5 py-1.5 rounded-lg bg-[#FAF8F5] border border-black/10 text-xs text-[#111111] font-mono"
              />
            </div>

            <select
              value={minRating}
              onChange={(e) => {
                setMinRating(Number(e.target.value));
                setPage(1);
              }}
              aria-label="Minimum rating"
              className="px-2.5 py-1.5 rounded-lg bg-[#FAF8F5] border border-black/10 text-xs text-[#111111]"
            >
              <option value={0}>Any Rating</option>
              <option value={4}>4.0+ Stars</option>
              <option value={4.5}>4.5+ Stars</option>
            </select>

            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs text-[#5C5852] hover:text-[#111111]"
            >
              <X className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      </div>

      <div className="mb-6 flex items-center justify-between text-xs text-[#5C5852]">
        <span className="font-mono tabular-nums">
          Showing {pageItems.length} of {filtered.length} products
        </span>
        <span className="font-mono tabular-nums">
          Page {safePage} / {totalPages}
        </span>
      </div>

      {loading && products.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
          {Array.from({ length: 6 }).map((_, i) => (
            <ProductCardSkeleton key={i} />
          ))}
        </div>
      ) : pageItems.length === 0 ? (
        <div className="rounded-xl bg-white border border-black/10 p-14 text-center">
          <p className="text-base font-medium text-[#111111] mb-2">
            No products matched your filter criteria.
          </p>
          <p className="text-sm text-[#5C5852] mb-6">
            Clear your search or broaden price and platform selections.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="px-5 py-2.5 rounded-lg bg-[#FF5532] text-xs font-semibold text-white"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
          {pageItems.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}

      {personalizedPicks.length > 0 && (
        <section className="mt-14 pt-10 border-t border-black/10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
            <div>
              <p className="text-xs font-medium text-[#FF5532] mb-1 inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Smart Recommendations</span>
              </p>
              <h2 className="font-display text-2xl font-semibold text-[#111111]">
                {wishlistIds.length > 0 || userCollections.length > 0
                  ? 'Matched to your saved preferences & budget'
                  : 'Curated Picks by Budget & Category'}
              </h2>
            </div>
            <Link
              to="/style-finder"
              className="text-xs font-semibold text-[#111111] hover:text-[#FF5532] whitespace-nowrap"
            >
              Open AI Style Finder →
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {personalizedPicks.map(({ product, reasons }) => (
              <div key={product.id} className="space-y-2">
                <ProductCard product={product} />
                {reasons.length > 0 && (
                  <p className="text-[11px] text-[#5C5852] px-1">
                    Match: {reasons.join(' · ')}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {totalPages > 1 && (
        <div className="mt-10 flex items-center justify-center gap-2">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="px-4 py-2 rounded-lg bg-white border border-black/10 text-xs font-medium text-[#111111] disabled:opacity-40"
          >
            Previous
          </button>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="px-4 py-2 rounded-lg bg-white border border-black/10 text-xs font-medium text-[#111111] disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
