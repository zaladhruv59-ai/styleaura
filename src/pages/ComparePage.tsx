import { Link } from 'react-router-dom';
import { ArrowLeftRight, ExternalLink, Trash2, X } from 'lucide-react';
import { SafeImage } from '../components/ui/SafeImage';
import { DisclosureStrip } from '../components/compliance/DisclosureStrip';
import { useStore } from '../contexts/StoreContext';
import { recordAffiliateClick } from '../services/firestoreService';
import { buildComparisonMatrix, validateSafeHref } from '../utils/catalog';
import {
  getPartnerComplianceMeta,
  PRODUCT_PRICE_DISCLAIMER,
} from '../utils/compliance';

export function ComparePage() {
  const {
    compareIds,
    products,
    toggleCompare,
    clearCompare,
    legalSettings,
    getPartnerByPlatform,
  } = useStore();
  const selected = products.filter((p) => compareIds.includes(p.id));
  const rows = buildComparisonMatrix(selected);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 text-[#111111]">
      <div className="mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#FF5532] mb-1.5">Comparison</p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#111111] mb-2">
            Product Comparison
          </h1>
          <p className="text-sm text-[#5C5852]">
            Side-by-side comparison across listed pricing, partner retailer, member ratings, variants, and specifications (up to 4 products).
          </p>
        </div>

        {selected.length > 0 && (
          <button
            type="button"
            onClick={clearCompare}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white border border-black/10 text-xs font-medium text-[#111111] hover:border-black/25 self-start sm:self-auto"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear All</span>
          </button>
        )}
      </div>

      {selected.length === 0 ? (
        <div className="rounded-xl bg-white border border-black/10 p-14 text-center max-w-xl mx-auto">
          <ArrowLeftRight className="w-8 h-8 text-[#FF5532] mx-auto mb-3" />
          <h2 className="font-display text-xl font-semibold text-[#111111] mb-2">
            No products selected to compare
          </h2>
          <p className="text-sm text-[#5C5852] mb-6">
            Click the compare icon on any product card or detail view to evaluate up to four items side by side.
          </p>
          <Link
            to="/products"
            className="inline-flex items-center px-5 py-2.5 rounded-lg bg-[#111111] hover:bg-[#FF5532] text-xs font-semibold text-white transition-colors"
          >
            Browse Catalog
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          <DisclosureStrip compact />
          <div className="overflow-x-auto rounded-xl bg-white border border-black/10">
          <table className="w-full text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="border-b border-black/10">
                <th className="p-5 w-48 text-xs font-medium text-[#5C5852] align-top">
                  Attribute
                </th>
                {selected.map((product) => (
                  <th key={product.id} className="p-5 align-top min-w-[220px]">
                    <div className="relative rounded-lg overflow-hidden bg-[#EDE9E0] aspect-[4/3] mb-3">
                      <SafeImage
                        src={product.mainThumbnailUrl || product.mainImageUrl}
                        alt={product.name}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => toggleCompare(product.id)}
                        aria-label={`Remove ${product.name} from comparison`}
                        className="absolute top-2 right-2 p-1.5 rounded-md bg-white/90 text-[#111111] hover:text-[#FF5532]"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <Link
                      to={`/products/${product.slug}`}
                      className="font-display text-base font-semibold text-[#111111] hover:text-[#FF5532] block mb-3"
                    >
                      {product.name}
                    </Link>
                    {(() => {
                      const partnerMeta = getPartnerComplianceMeta(
                        getPartnerByPlatform(product.platform),
                        product.platform,
                        legalSettings,
                      );
                      return (
                        <div>
                          <a
                            href={validateSafeHref(product.affiliateUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() =>
                              void recordAffiliateClick(
                                product,
                                'compare-table',
                                legalSettings.analyticsConsentRequired,
                              )
                            }
                            className="inline-flex items-center justify-center gap-1.5 w-full px-3 py-2 rounded-lg bg-[#FF5532] hover:bg-[#E24322] text-xs font-semibold text-white transition-colors"
                          >
                            <span>{partnerMeta.ctaLabel}</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                          <p className="mt-1.5 text-[11px] font-normal text-[#5C5852] text-center">
                            {partnerMeta.disclosureLabel}
                          </p>
                        </div>
                      );
                    })()}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-black/10 text-sm">
              {rows.map((row) => (
                <tr key={row.label} className="hover:bg-[#FAF8F5]">
                  <td className="p-4 text-xs font-medium text-[#5C5852] align-top">
                    {row.label}
                  </td>
                  {row.values.map((val, idx) => (
                    <td
                      key={`${row.label}-${idx}`}
                      className="p-4 text-[#111111] font-mono tabular-nums align-top text-xs sm:text-sm"
                    >
                      {val}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          <p className="text-xs text-[#5C5852] leading-relaxed">
            {PRODUCT_PRICE_DISCLAIMER}
          </p>
        </div>
      )}
    </div>
  );
}
