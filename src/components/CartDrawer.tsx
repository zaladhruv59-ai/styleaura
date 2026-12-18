import { Link } from 'react-router-dom';
import { ExternalLink, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useStore } from '../contexts/StoreContext';
import { recordAffiliateClick } from '../services/firestoreService';
import { formatINR, validateSafeHref } from '../utils/catalog';
import { getPartnerComplianceMeta } from '../utils/compliance';
import { SafeImage } from './ui/SafeImage';

export function CartDrawer() {
  const {
    cartDrawerOpen,
    setCartDrawerOpen,
    cartItems,
    products,
    legalSettings,
    getPartnerByPlatform,
    updateCartQuantity,
    removeFromCart,
  } = useStore();

  if (!cartDrawerOpen) return null;

  const resolvedItems = cartItems
    .map((item) => {
      const product = products.find((p) => p.id === item.productId);
      return product ? { item, product } : null;
    })
    .filter(Boolean) as Array<{
    item: (typeof cartItems)[number];
    product: (typeof products)[number];
  }>;

  const estimatedTotal = resolvedItems.reduce(
    (sum, entry) => sum + entry.product.currentPrice * entry.item.quantity,
    0,
  );

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50"
      role="dialog"
      aria-modal="true"
      aria-label="Curated Shopping Shortlist"
    >
      <div className="w-full max-w-md h-full bg-[#FAF8F5] border-l border-black/10 flex flex-col text-[#111111]">
        <div className="px-6 py-4 border-b border-black/10 flex items-center justify-between bg-white">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-4 h-4 text-[#FF5532]" />
            <h2 className="font-display text-lg font-semibold text-[#111111]">
              Shopping Shortlist
            </h2>
            <span className="text-xs font-mono text-[#5C5852] tabular-nums">
              ({resolvedItems.length})
            </span>
          </div>
          <button
            type="button"
            onClick={() => setCartDrawerOpen(false)}
            aria-label="Close shortlist drawer"
            className="p-2 rounded-lg text-[#5C5852] hover:text-[#111111] hover:bg-[#F3F0EA]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {resolvedItems.length === 0 ? (
            <div className="py-16 text-center">
              <p className="text-sm font-medium text-[#111111] mb-2">
                Your shortlist is currently empty.
              </p>
              <p className="text-xs text-[#5C5852] mb-6 max-w-xs mx-auto">
                Save curated finds from the catalog to compare prices and complete checkout on partner platforms.
              </p>
              <Link
                to="/products"
                onClick={() => setCartDrawerOpen(false)}
                className="inline-flex items-center px-5 py-2.5 rounded-lg bg-[#111111] hover:bg-[#FF5532] text-xs font-semibold text-white transition-colors"
              >
                Browse Catalog
              </Link>
            </div>
          ) : (
            resolvedItems.map(({ item, product }) => {
              const compliance = getPartnerComplianceMeta(
                getPartnerByPlatform(product.platform),
                product.platform,
                legalSettings,
              );
              return (
                <div
                  key={item.id}
                  className="p-3.5 rounded-xl bg-white border border-black/10 flex gap-3.5"
                >
                  <SafeImage
                    src={product.mainThumbnailUrl || product.mainImageUrl}
                    alt={product.name}
                    className="w-20 h-20 rounded-lg object-cover shrink-0 bg-[#EDE9E0]"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-[#5C5852] truncate">
                      {product.platform} · {item.variantLabel || 'Standard'}
                    </p>
                    <Link
                      to={`/products/${product.slug}`}
                      onClick={() => setCartDrawerOpen(false)}
                      className="text-sm font-semibold text-[#111111] hover:text-[#FF5532] line-clamp-1"
                    >
                      {product.name}
                    </Link>
                    <p className="text-sm font-mono font-semibold text-[#111111] tabular-nums mt-1">
                      {formatINR(product.currentPrice)}
                    </p>

                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      <div className="inline-flex items-center border border-black/10 rounded-lg bg-[#FAF8F5]">
                        <button
                          type="button"
                          onClick={() => updateCartQuantity(item.id, item.quantity - 1)}
                          aria-label={`Decrease quantity for ${product.name}`}
                          className="p-1.5 text-[#5C5852] hover:text-[#111111]"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="px-2.5 text-xs font-mono tabular-nums text-[#111111]">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCartQuantity(item.id, item.quantity + 1)}
                          aria-label={`Increase quantity for ${product.name}`}
                          className="p-1.5 text-[#5C5852] hover:text-[#111111]"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <a
                          href={validateSafeHref(product.affiliateUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() =>
                            void recordAffiliateClick(
                              product,
                              'cart-drawer',
                              legalSettings.analyticsConsentRequired,
                            )
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#FF5532] hover:bg-[#E24322] text-xs font-medium text-white whitespace-nowrap transition-colors"
                        >
                          <span>{compliance.isAffiliateApproved ? 'Buy' : 'View'}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                        <button
                          type="button"
                          onClick={() => void removeFromCart(item.id)}
                          aria-label={`Remove ${product.name} from shortlist`}
                          className="p-1.5 text-[#5C5852] hover:text-[#FF5532]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {resolvedItems.length > 0 && (
          <div className="p-5 border-t border-black/10 bg-white space-y-1.5">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#5C5852]">Estimated Total</span>
              <span className="font-mono font-semibold text-[#111111] tabular-nums">
                {formatINR(estimatedTotal)}
              </span>
            </div>
            <p className="text-[11px] text-[#5C5852] leading-relaxed">
              StyleAura does not process orders. Checkout completes directly on each retailer’s
              site.{' '}
              <Link
                to="/purchases-shipping-returns"
                onClick={() => setCartDrawerOpen(false)}
                className="underline text-[#111111]"
              >
                Purchases &amp; Returns Info
              </Link>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
