import { Link } from 'react-router-dom';
import { ArrowLeftRight, ExternalLink, Heart } from 'lucide-react';
import { useStore } from '../contexts/StoreContext';
import { recordAffiliateClick, recordProductClick } from '../services/firestoreService';
import type { Product } from '../types';
import { getNormalizedProductOffers } from '../utils/affiliateTools';
import {
  calculateDiscountPercent,
  formatINR,
  validateSafeHref,
} from '../utils/catalog';
import { getPartnerComplianceMeta } from '../utils/compliance';
import { SafeImage } from './ui/SafeImage';

interface ProductCardProps {
  product: Product;
  variant?: 'default' | 'editorial';
}

export function ProductCard({ product, variant = 'default' }: ProductCardProps) {
  const {
    isInWishlist,
    toggleWishlist,
    compareIds,
    toggleCompare,
    legalSettings,
    getPartnerByPlatform,
  } = useStore();
  const wishlisted = isInWishlist(product.id);
  const compared = compareIds.includes(product.id);

  const partner = getPartnerByPlatform(product.platform);
  const compliance = getPartnerComplianceMeta(partner, product.platform, legalSettings);
  const consentRequired = legalSettings.analyticsConsentRequired;

  const offers = getNormalizedProductOffers(product);
  const lowestOfferPrice = Math.min(...offers.map((o) => o.currentPrice));
  const extraStoreCount = Math.max(0, offers.length - 1);

  const discount =
    product.discountPercent ??
    calculateDiscountPercent(product.currentPrice, product.originalPrice);

  const secondaryImage = product.galleryImages?.find(
    (img) => img.url && img.url !== product.mainImageUrl,
  )?.url;

  return (
    <article className="group flex flex-col rounded-xl bg-white border border-black/10 overflow-hidden transition-all duration-300 ease-out hover:-translate-y-1 hover:border-black/25 hover:shadow-[0_18px_40px_rgba(17,17,17,0.08)]">
      <Link
        to={`/products/${product.slug}`}
        onClick={() => void recordProductClick(product, consentRequired)}
        className={`relative block bg-[#EDE9E0] overflow-hidden ${
          variant === 'editorial' ? 'aspect-[3/4]' : 'aspect-[4/3]'
        }`}
      >
        <SafeImage
          src={product.mainThumbnailUrl || product.mainImageUrl}
          alt={product.name}
          fallbackTitle={product.name}
          className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
        />
        {secondaryImage && (
          <img
            src={secondaryImage}
            alt={`${product.name} alternate angle`}
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-0 transition-opacity duration-500 ease-out group-hover:opacity-100"
          />
        )}
      </Link>

      <div className="p-5 flex flex-col flex-1">
        {/* Zero-pill unboxed metadata with middle-dot separators */}
        <p className="text-xs font-medium text-[#5C5852] mb-1.5 flex items-center gap-1.5 truncate">
          <span className="text-[#111111] font-semibold">
            {product.platform}
            {extraStoreCount > 0 ? ` +${extraStoreCount} store` : ''}
          </span>
          <span aria-hidden="true">·</span>
          <span className="truncate">{product.categoryName || product.categorySlug}</span>
          {typeof product.rating === 'number' && product.rating > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#111111] tabular-nums">
                {product.rating.toFixed(1)} ★
              </span>
            </>
          )}
        </p>

        <Link
          to={`/products/${product.slug}`}
          onClick={() => void recordProductClick(product, consentRequired)}
          className="font-display text-lg font-semibold text-[#111111] group-hover:text-[#FF5532] transition-colors line-clamp-2 mb-3 leading-snug"
        >
          {product.name}
        </Link>

        {/* Tabular pricing */}
        <div className="mt-auto pt-3 border-t border-black/10 space-y-1">
          <div className="flex items-baseline gap-2.5 flex-wrap">
            <span className="text-lg font-mono font-semibold text-[#111111] tabular-nums">
              {extraStoreCount > 0
                ? `From ${formatINR(lowestOfferPrice)}`
                : formatINR(product.currentPrice)}
            </span>
            {product.originalPrice && product.originalPrice > product.currentPrice && (
              <span className="text-xs font-mono text-[#78746E] line-through tabular-nums">
                {formatINR(product.originalPrice)}
              </span>
            )}
            {discount > 0 && (
              <span className="text-xs font-mono font-semibold text-[#FF5532] tabular-nums">
                {discount}% off
              </span>
            )}
          </div>
          <p className="text-[11px] text-[#78746E] leading-snug">
            {extraStoreCount > 0
              ? `Compare ${offers.length} retailers · ${compliance.disclosureLabel}`
              : `${compliance.disclosureLabel} · Verify final price on ${product.platform}.`}
          </p>
        </div>

        <div className="mt-3.5 flex items-center gap-2">
          <a
            href={validateSafeHref(product.affiliateUrl)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => void recordAffiliateClick(product, 'product-card', consentRequired)}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-[#111111] hover:bg-[#FF5532] text-xs font-semibold text-white transition-colors whitespace-nowrap"
          >
            <span>{compliance.isAffiliateApproved ? 'Buy Now' : 'View Retailer'}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>

          <Link
            to={`/products/${product.slug}`}
            onClick={() => void recordProductClick(product, consentRequired)}
            className="px-3 py-2.5 rounded-lg bg-[#F3F0EA] hover:bg-[#E7E2D8] border border-black/10 text-xs font-medium text-[#111111] transition-colors whitespace-nowrap"
          >
            Details
          </Link>

          <button
            type="button"
            onClick={() => void toggleWishlist(product.id)}
            aria-label={
              wishlisted
                ? `Remove ${product.name} from wishlist`
                : `Save ${product.name} to wishlist`
            }
            className={`p-2.5 rounded-lg border transition-colors ${
              wishlisted
                ? 'bg-[#FF5532]/10 border-[#FF5532]/40 text-[#FF5532]'
                : 'bg-[#FAF8F5] border-black/10 text-[#5C5852] hover:text-[#111111]'
            }`}
          >
            <Heart className={`w-4 h-4 ${wishlisted ? 'fill-current' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => toggleCompare(product.id)}
            aria-label={
              compared
                ? `Remove ${product.name} from comparison`
                : `Compare ${product.name}`
            }
            className={`p-2.5 rounded-lg border transition-colors ${
              compared
                ? 'bg-[#111111] border-[#111111] text-white'
                : 'bg-[#FAF8F5] border-black/10 text-[#5C5852] hover:text-[#111111]'
            }`}
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </article>
  );
}
