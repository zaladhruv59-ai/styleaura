import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Loader2, Sparkles, SlidersHorizontal } from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { DisclosureStrip } from '../components/compliance/DisclosureStrip';
import { useStore } from '../contexts/StoreContext';
import type { ShoppingPlatform } from '../types';
import { getNormalizedProductOffers } from '../utils/affiliateTools';
import { recommendPersonalizedProducts } from '../utils/recommendations';

interface AiRecommendation {
  productId: string;
  reason: string;
}

const PRESET_BRIEFS = [
  {
    label: 'Thoughtful Gift Under ₹2,500',
    query: 'Practical gift idea under 2500 with refined minimalist packaging',
    occasion: 'Gifting',
    budget: '2500',
  },
  {
    label: 'Studio Audio & Desk Gear',
    query: 'Clean desk audio setup with wireless headphones or DAC hardware',
    occasion: 'Work From Home',
    budget: '15000',
  },
  {
    label: 'Monochrome Tailored Wardrobe',
    query: 'Structured dark blazer, timepiece, or minimalist street sneakers',
    occasion: 'Smart Casual',
    budget: '5000',
  },
  {
    label: 'Daily Skincare Ritual',
    query: 'Gentle barrier-repair serum or daily personal care essential',
    occasion: 'Self-Care',
    budget: '1000',
  },
];

export function StyleFinderPage() {
  const { products, wishlistIds, userCollections } = useStore();
  const [searchParams] = useSearchParams();

  const [query, setQuery] = useState(searchParams.get('q') || '');
  const [occasion, setOccasion] = useState('');
  const [budgetMax, setBudgetMax] = useState('');
  const [preferredPlatform, setPreferredPlatform] = useState<ShoppingPlatform | 'all'>('all');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [assistantSummary, setAssistantSummary] = useState('');
  const [recommendations, setRecommendations] = useState<AiRecommendation[]>([]);

  useEffect(() => {
    const q = searchParams.get('q');
    if (q) setQuery(q);
  }, [searchParams]);

  const productMap = useMemo(() => {
    const map = new Map<string, (typeof products)[number]>();
    for (const p of products) map.set(p.id, p);
    return map;
  }, [products]);

  const matchedProducts = useMemo(
    () =>
      recommendations
        .map((rec) => {
          const product = productMap.get(rec.productId);
          return product ? { product, reason: rec.reason } : null;
        })
        .filter(
          (item): item is { product: (typeof products)[number]; reason: string } =>
            item !== null,
        ),
    [recommendations, productMap],
  );

  const fallbackBudgetRecs = useMemo(
    () =>
      recommendPersonalizedProducts(products, wishlistIds, userCollections, {
        maxBudget: budgetMax ? Number(budgetMax) : undefined,
        preferredPlatform,
        limit: 3,
      }),
    [products, wishlistIds, userCollections, budgetMax, preferredPlatform],
  );

  const runFinder = async (overrideQuery?: string, overrideOccasion?: string, overrideBudget?: string) => {
    const activeQuery = (overrideQuery ?? query).trim();
    const activeOccasion = (overrideOccasion ?? occasion).trim();
    const activeBudgetStr = (overrideBudget ?? budgetMax).trim();

    if (activeQuery.length < 3) {
      setError('Please describe the style, occasion, or recipient in at least a few words.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const compactCatalog = products
        .filter((p) => p.status === 'published')
        .slice(0, 40)
        .map((p) => {
          const offers = getNormalizedProductOffers(p);
          const bestPrice = Math.min(...offers.map((o) => o.currentPrice));
          return {
            id: p.id,
            name: p.name,
            brand: p.brand || '',
            category: p.categoryName || p.categorySlug,
            platform: offers.map((o) => o.platform).join(', '),
            price: bestPrice,
            originalPrice: p.originalPrice,
          };
        });

      const res = await fetch('/api/style-finder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: activeQuery,
          occasion: activeOccasion || undefined,
          budgetMax: activeBudgetStr ? Number(activeBudgetStr) : undefined,
          preferredPlatform,
          products: compactCatalog,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not complete Style Finder request.');
      }

      setAssistantSummary(data.assistantSummary || '');
      setRecommendations(Array.isArray(data.recommendations) ? data.recommendations : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Style Finder.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runFinder();
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 text-[#111111]">
      <div className="max-w-3xl mb-8">
        <p className="text-xs font-medium text-[#FF5532] mb-1.5 inline-flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Style Finder Concierge</span>
        </p>
        <h1 className="font-display text-3xl sm:text-5xl font-semibold text-[#111111] tracking-tight mb-3">
          Describe the occasion, aesthetic, or budget.
        </h1>
        <p className="text-sm sm:text-base text-[#5C5852] leading-relaxed">
          Get tailored recommendations grounded strictly in our live curated catalog across Amazon India, Flipkart, and partner listings.
        </p>
      </div>

      <div className="mb-8">
        <DisclosureStrip compact />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Form Panel */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 rounded-xl bg-white border border-black/10 p-6 space-y-5"
        >
          <div>
            <p className="text-xs font-semibold text-[#111111] mb-2.5">
              Quick Prompts
            </p>
            <div className="flex flex-wrap gap-2">
              {PRESET_BRIEFS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setQuery(preset.query);
                    setOccasion(preset.occasion);
                    setBudgetMax(preset.budget);
                    void runFinder(preset.query, preset.occasion, preset.budget);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#FAF8F5] hover:bg-[#F3F0EA] border border-black/10 text-xs font-medium text-[#111111] transition-colors text-left"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="sf-query" className="block text-xs font-medium text-[#5C5852] mb-1.5">
              What are you looking for? *
            </label>
            <textarea
              id="sf-query"
              rows={3}
              required
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. Looking for a refined anniversary gift under ₹5,000 or minimalist headphones for focused work..."
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111] placeholder:text-[#78746E] focus:outline-none focus:border-[#FF5532]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="sf-budget" className="block text-xs font-medium text-[#5C5852] mb-1.5">
                Max Budget (INR)
              </label>
              <input
                id="sf-budget"
                type="number"
                min={0}
                value={budgetMax}
                onChange={(e) => setBudgetMax(e.target.value)}
                placeholder="e.g. 5000"
                className="w-full px-3.5 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111] font-mono focus:outline-none focus:border-[#FF5532]"
              />
            </div>
            <div>
              <label htmlFor="sf-platform" className="block text-xs font-medium text-[#5C5852] mb-1.5">
                Preferred Retailer
              </label>
              <select
                id="sf-platform"
                value={preferredPlatform}
                onChange={(e) => setPreferredPlatform(e.target.value as ShoppingPlatform | 'all')}
                className="w-full px-3.5 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111] focus:outline-none focus:border-[#FF5532]"
              >
                <option value="all">Any Retailer</option>
                <option value="Amazon">Amazon</option>
                <option value="Flipkart">Flipkart</option>
                <option value="Meesho">Meesho</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="sf-occasion" className="block text-xs font-medium text-[#5C5852] mb-1.5">
              Occasion or Aesthetic (Optional)
            </label>
            <input
              id="sf-occasion"
              type="text"
              value={occasion}
              onChange={(e) => setOccasion(e.target.value)}
              placeholder="e.g. Everyday carry, Birthday gift, Minimalist studio"
              className="w-full px-3.5 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111] focus:outline-none focus:border-[#FF5532]"
            />
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-[#FF5532]/10 border border-[#FF5532]/25 text-xs text-[#C73517]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#FF5532] hover:bg-[#E24322] text-sm font-semibold text-white transition-colors disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Curating Matches...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Find Matching Products</span>
              </>
            )}
          </button>
        </form>

        {/* Results Panel */}
        <div className="lg:col-span-7 space-y-6">
          {assistantSummary ? (
            <div className="rounded-xl bg-[#111111] text-[#FAF8F5] p-6 space-y-2">
              <p className="text-xs font-medium text-[#FF5532]">Editorial Recommendation</p>
              <p className="text-sm sm:text-base leading-relaxed text-white/90">
                {assistantSummary}
              </p>
            </div>
          ) : (
            <div className="rounded-xl bg-[#F3F0EA] border border-black/10 p-6 flex items-start gap-4">
              <SlidersHorizontal className="w-5 h-5 text-[#FF5532] shrink-0 mt-0.5" />
              <div>
                <h2 className="font-display text-lg font-semibold text-[#111111] mb-1">
                  Grounded strictly to real catalog inventory
                </h2>
                <p className="text-xs sm:text-sm text-[#5C5852] leading-relaxed">
                  Choose a quick prompt on the left or type what you need—recommendations return live StyleAura items with verified links and pricing across retailers.
                </p>
              </div>
            </div>
          )}

          {matchedProducts.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {matchedProducts.map(({ product, reason }) => (
                <div key={product.id} className="space-y-2">
                  <ProductCard product={product} />
                  <p className="text-xs text-[#5C5852] bg-[#F3F0EA] border border-black/10 rounded-lg px-3 py-2">
                    <span className="font-semibold text-[#111111]">Why it fits:</span> {reason}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            !loading &&
            fallbackBudgetRecs.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-display text-xl font-semibold text-[#111111]">
                    Suggested starting points
                  </h2>
                  <Link
                    to="/products"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#111111] hover:text-[#FF5532]"
                  >
                    <span>Full Catalog</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {fallbackBudgetRecs.slice(0, 2).map(({ product, reasons }) => (
                    <div key={product.id} className="space-y-2">
                      <ProductCard product={product} />
                      <p className="text-xs text-[#5C5852] px-1">
                        {reasons.join(' · ')}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}
