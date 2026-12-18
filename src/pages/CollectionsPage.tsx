import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { DisclosureStrip } from '../components/compliance/DisclosureStrip';
import { SafeImage } from '../components/ui/SafeImage';
import { useStore } from '../contexts/StoreContext';

export function CollectionsPage() {
  const { collections, products } = useStore();

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 text-[#111111]">
      <div className="mb-10">
        <p className="text-xs font-medium text-[#FF5532] mb-1.5">Curations</p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#111111] mb-2">
          Curated Collections
        </h1>
        <p className="text-sm text-[#5C5852]">
          Seasonal edits, value spotlights, and editorial pairings across partner retailers.
        </p>
      </div>

      <div className="mb-8">
        <DisclosureStrip compact />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {collections.map((col) => {
          const itemCount = col.productIds.filter((id) =>
            products.some((p) => p.id === id),
          ).length;
          return (
            <Link
              key={col.id}
              to={`/collections/${col.slug}`}
              className="group rounded-xl bg-white border border-black/10 overflow-hidden hover:border-black/25 transition-colors flex flex-col sm:flex-row"
            >
              <div className="sm:w-52 aspect-[4/3] sm:aspect-auto bg-[#EDE9E0] shrink-0 overflow-hidden">
                <SafeImage
                  src={col.imageUrl}
                  alt={col.name}
                  fallbackTitle={col.name}
                  className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                />
              </div>
              <div className="p-6 flex-1 flex flex-col justify-center">
                <p className="text-xs font-mono text-[#5C5852] tabular-nums mb-1.5">
                  {itemCount} curated items
                </p>
                <h2 className="font-display text-xl font-semibold text-[#111111] group-hover:text-[#FF5532] transition-colors mb-2">
                  {col.name}
                </h2>
                <p className="text-sm text-[#5C5852] line-clamp-2 mb-4">
                  {col.description}
                </p>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#111111]">
                  <span>Explore Collection</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

export function CollectionDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { collections, products } = useStore();

  const collection = collections.find((c) => c.slug === slug);

  if (!collection) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-20 text-center">
        <h1 className="font-display text-3xl font-semibold text-[#111111] mb-3">
          Collection not found
        </h1>
        <Link
          to="/collections"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#111111] text-sm font-semibold text-white"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Collections</span>
        </Link>
      </div>
    );
  }

  const colProducts = products.filter((p) => collection.productIds.includes(p.id));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 text-[#111111]">
      <Link
        to="/collections"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5C5852] hover:text-[#111111] mb-4"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>All Collections</span>
      </Link>

      <div className="mb-8 pb-8 border-b border-black/10 space-y-5">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#111111] mb-2">
            {collection.name}
          </h1>
          <p className="text-sm text-[#5C5852] max-w-2xl">
            {collection.description}
          </p>
        </div>
        <DisclosureStrip compact />
      </div>

      {colProducts.length === 0 ? (
        <div className="rounded-xl bg-white border border-black/10 p-12 text-center">
          <p className="text-sm text-[#5C5852] mb-4">
            No products assigned to this collection yet.
          </p>
          <Link
            to="/products"
            className="inline-flex items-center px-4 py-2 rounded-lg bg-[#111111] text-xs font-semibold text-white"
          >
            Browse Catalog
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
          {colProducts.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
    </div>
  );
}
