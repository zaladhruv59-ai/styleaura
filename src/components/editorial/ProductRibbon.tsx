import { Link } from 'react-router-dom';
import type { Product } from '../../types';
import { formatINR } from '../../utils/catalog';
import { SafeImage } from '../ui/SafeImage';

interface ProductRibbonProps {
  products: Product[];
  direction?: 'left' | 'right';
}

export function ProductRibbon({
  products,
  direction = 'left',
}: ProductRibbonProps) {
  if (products.length === 0) return null;

  // Duplicate enough times for a seamless continuous marquee strip
  const trackItems = [...products, ...products, ...products];

  return (
    <div className="ribbon-container overflow-hidden w-full py-2 select-none">
      <div
        className={
          direction === 'left' ? 'animate-ribbon-left gap-6' : 'animate-ribbon-right gap-6'
        }
      >
        {trackItems.map((product, index) => (
          <Link
            key={`${product.id}-${index}`}
            to={`/products/${product.slug}`}
            className="group w-72 sm:w-80 shrink-0 rounded-xl bg-white border border-black/10 overflow-hidden hover:border-[#FF5532] transition-all duration-300 hover:-translate-y-1"
          >
            <div className="aspect-[4/3] bg-[#EDE9E0] overflow-hidden">
              <SafeImage
                src={product.mainThumbnailUrl || product.mainImageUrl}
                alt={product.name}
                fallbackTitle={product.name}
                className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
              />
            </div>
            <div className="p-4 flex items-baseline justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[#5C5852] truncate">
                  {product.platform} · {product.categoryName || product.categorySlug}
                </p>
                <p className="text-sm font-semibold text-[#111111] truncate mt-0.5 group-hover:text-[#FF5532] transition-colors">
                  {product.name}
                </p>
              </div>
              <span className="text-sm font-mono font-semibold text-[#111111] tabular-nums shrink-0">
                {formatINR(product.currentPrice)}
              </span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
