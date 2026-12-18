import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { DisclosureStrip } from '../components/compliance/DisclosureStrip';
import { ProductPerspectiveStage } from '../components/editorial/ProductPerspectiveStage';
import { useStore } from '../contexts/StoreContext';
import type { ShoppingPlatform } from '../types';
import { filterAndSortProducts, type SortOption } from '../utils/catalog';

export function CategoryDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { categories, products } = useStore();
  const [platformFilter, setPlatformFilter] = useState<ShoppingPlatform | 'ALL'>('ALL');
  const [sortBy, setSortBy] = useState<SortOption>('featured');

  const category = categories.find((c) => c.slug === slug);

  const filteredProducts = useMemo(
    () =>
      filterAndSortProducts(products, {
        categorySlug: slug,
        platform: platformFilter,
        sortBy,
      }),
    [products, slug, platformFilter, sortBy],
  );

  if (!category) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-24 text-center">
        <h1 className="font-display text-3xl font-semibold text-[#111111] mb-3">
          Category not found
        </h1>
        <p className="text-sm text-[#5C5852] mb-6">
          This department does not exist or has been hidden.
        </p>
        <Link
          to="/categories"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#111111] text-sm font-semibold text-white"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Categories</span>
        </Link>
      </div>
    );
  }

  const stageProduct = filteredProducts[0];
  const stageImages = stageProduct
    ? [{ url: stageProduct.mainImageUrl, alt: stageProduct.name }]
    : category.imageUrl
      ? [{ url: category.imageUrl, alt: category.name }]
      : [];

  return (
    <div className="bg-[#FAF8F5] text-[#111111]">
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-10 pb-14 border-b border-black/10">
        <Link
          to="/categories"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5C5852] hover:text-[#111111] mb-6"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>All Categories</span>
        </Link>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-5 space-y-4">
            <p className="text-xs font-medium text-[#FF5532]">
              Editorial Department
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#111111]">
              {category.name}
            </h1>
            <p className="text-sm text-[#5C5852] leading-relaxed">
              {category.description}
            </p>
            <p className="text-xs font-mono text-[#78746E] tabular-nums pt-2">
              {filteredProducts.length} curated items available
            </p>
          </div>

          <div className="lg:col-span-7">
            <ProductPerspectiveStage
              images={stageImages}
              title={stageProduct?.name || category.name}
              subtitle={stageProduct ? `${stageProduct.platform} · ${stageProduct.name}` : category.name}
              aspectClass="aspect-[16/10]"
            />
          </div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-6">
        <DisclosureStrip compact />
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-black/10 mb-8">
          <div className="flex flex-wrap items-center gap-2">
            {(['ALL', 'Amazon', 'Flipkart', 'Meesho'] as const).map((plat) => (
              <button
                key={plat}
                type="button"
                onClick={() => setPlatformFilter(plat)}
                className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                  platformFilter === plat
                    ? 'bg-[#111111] border-[#111111] text-white'
                    : 'bg-white border-black/10 text-[#5C5852] hover:text-[#111111]'
                }`}
              >
                {plat === 'ALL' ? 'All Platforms' : plat}
              </button>
            ))}
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            aria-label="Sort category products"
            className="px-3.5 py-2 rounded-lg bg-white border border-black/10 text-xs text-[#111111] focus:outline-none focus:border-[#FF5532]"
          >
            <option value="featured">Featured</option>
            <option value="popular">Popular</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
          </select>
        </div>

        {filteredProducts.length === 0 ? (
          <div className="rounded-xl bg-white border border-black/10 p-12 text-center">
            <p className="text-sm text-[#5C5852] mb-4">
              No products matched this platform filter in {category.name}.
            </p>
            <button
              type="button"
              onClick={() => setPlatformFilter('ALL')}
              className="px-4 py-2 rounded-lg bg-[#FF5532] text-xs font-semibold text-white"
            >
              Show All Platforms
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
            {filteredProducts.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
