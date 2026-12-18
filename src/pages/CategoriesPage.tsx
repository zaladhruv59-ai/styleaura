import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { SafeImage } from '../components/ui/SafeImage';
import { useStore } from '../contexts/StoreContext';

export function CategoriesPage() {
  const { categories, products } = useStore();

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 text-[#111111]">
      <div className="mb-10">
        <p className="text-xs font-medium text-[#FF5532] mb-1.5">Departments</p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#111111] mb-2">
          Curated Shopping Categories
        </h1>
        <p className="text-sm text-[#5C5852] max-w-2xl">
          Browse structured fashion, footwear, horology, culinary design, and personal care departments curated across partner marketplaces.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
        {categories.map((cat) => {
          const count = products.filter((p) => p.categorySlug === cat.slug).length;
          return (
            <Link
              key={cat.id}
              to={`/categories/${cat.slug}`}
              className="group rounded-xl bg-white border border-black/10 overflow-hidden hover:border-black/25 transition-all duration-300 hover:-translate-y-1 flex flex-col"
            >
              <div className="aspect-[16/10] bg-[#EDE9E0] overflow-hidden">
                <SafeImage
                  src={cat.imageUrl || cat.thumbnailUrl}
                  alt={cat.name}
                  fallbackTitle={cat.name}
                  className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                />
              </div>

              <div className="p-6 flex-1 flex flex-col">
                <p className="text-xs font-mono text-[#5C5852] tabular-nums mb-1.5">
                  {count} {count === 1 ? 'product' : 'products'}
                </p>
                <h2 className="font-display text-xl font-semibold text-[#111111] group-hover:text-[#FF5532] transition-colors mb-2">
                  {cat.name}
                </h2>
                <p className="text-sm text-[#5C5852] line-clamp-2 mb-5">
                  {cat.description}
                </p>
                <div className="mt-auto inline-flex items-center gap-1.5 text-xs font-semibold text-[#111111]">
                  <span>Browse {cat.name}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
