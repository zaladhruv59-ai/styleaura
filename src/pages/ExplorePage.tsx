import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { DisclosureStrip } from '../components/compliance/DisclosureStrip';
import { ProductPerspectiveStage } from '../components/editorial/ProductPerspectiveStage';
import { ProductRibbon } from '../components/editorial/ProductRibbon';
import { useStore } from '../contexts/StoreContext';

export function ExplorePage() {
  const { categories, products } = useStore();
  const [selectedSlug, setSelectedSlug] = useState<string>(
    categories[0]?.slug || 'electronics',
  );

  const activeCategory =
    categories.find((c) => c.slug === selectedSlug) || categories[0];

  const categoryProducts = products.filter(
    (p) => p.categorySlug === activeCategory?.slug,
  );

  const featuredForStage = categoryProducts[0] || products[0];
  const stageImages = featuredForStage
    ? [
        { url: featuredForStage.mainImageUrl, alt: featuredForStage.name },
        ...(featuredForStage.galleryImages || []).map((g) => ({
          url: g.url,
          alt: g.alt || featuredForStage.name,
        })),
      ]
    : activeCategory?.imageUrl
      ? [{ url: activeCategory.imageUrl, alt: activeCategory.name }]
      : [];

  return (
    <div className="bg-[#FAF8F5] text-[#111111]">
      {/* Editorial Lookbook Stage */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-10 pb-14 border-b border-black/10">
        <div className="mb-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div>
            <p className="text-xs font-medium text-[#FF5532] mb-2">
              Editorial Motion Lookbook
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#111111]">
              {activeCategory?.name || 'Curated Departments'}
            </h1>
            <p className="text-sm text-[#5C5852] mt-2 max-w-2xl">
              {activeCategory?.description}
            </p>
          </div>

          <div className="flex items-center gap-1.5 p-1.5 rounded-xl bg-[#F3F0EA] border border-black/10 overflow-x-auto max-w-full">
            {categories.slice(0, 7).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedSlug(cat.slug)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  cat.slug === activeCategory?.slug
                    ? 'bg-[#111111] text-white'
                    : 'text-[#5C5852] hover:text-[#111111]'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7">
            <ProductPerspectiveStage
              images={stageImages}
              title={featuredForStage?.name || activeCategory?.name || 'Showcase'}
              subtitle={
                featuredForStage
                  ? `${featuredForStage.platform} · ${featuredForStage.name}`
                  : activeCategory?.name
              }
              aspectClass="aspect-[16/10]"
            />
          </div>

          <div className="lg:col-span-5 rounded-xl bg-[#F3F0EA] border border-black/10 p-8 space-y-4">
            <p className="text-xs font-mono text-[#5C5852] tabular-nums">
              {categoryProducts.length} curated items in {activeCategory?.name}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#111111]">
              {featuredForStage?.name || activeCategory?.name}
            </h2>
            <p className="text-sm text-[#5C5852] leading-relaxed">
              {featuredForStage?.description || activeCategory?.description}
            </p>
            <div className="pt-2 flex flex-wrap gap-3">
              {featuredForStage && (
                <Link
                  to={`/products/${featuredForStage.slug}`}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FF5532] hover:bg-[#E24322] text-xs font-semibold text-white transition-colors"
                >
                  <span>Inspect Featured Item</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              )}
              {activeCategory && (
                <Link
                  to={`/categories/${activeCategory.slug}`}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white border border-black/10 text-xs font-semibold text-[#111111] hover:border-black/25 transition-colors"
                >
                  <span>View Department</span>
                </Link>
              )}
            </div>
          </div>
        </div>

        <div className="mt-8">
          <DisclosureStrip compact />
        </div>
      </section>

      {/* Horizontal Showcase Strip */}
      <section className="py-10 bg-[#F3F0EA] border-b border-black/10">
        <ProductRibbon products={products} direction="right" />
      </section>

      {/* Filtered Objects */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14">
        <div className="flex items-center justify-between mb-6">
          <h2 className="font-display text-2xl font-semibold text-[#111111]">
            Objects in {activeCategory?.name}
          </h2>
          {activeCategory && (
            <Link
              to={`/categories/${activeCategory.slug}`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#111111] hover:text-[#FF5532]"
            >
              <span>All in {activeCategory.name}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>

        {categoryProducts.length === 0 ? (
          <div className="rounded-xl bg-white border border-black/10 p-12 text-center">
            <p className="text-sm text-[#5C5852] mb-4">
              No products published in this department yet.
            </p>
            <Link
              to="/products"
              className="inline-flex items-center px-5 py-2.5 rounded-lg bg-[#111111] text-xs font-semibold text-white"
            >
              Browse All Products
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
            {categoryProducts.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
