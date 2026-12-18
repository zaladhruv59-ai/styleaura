import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Menu, Search, Sparkles, X } from 'lucide-react';
import { SafeImage } from './ui/SafeImage';
import { useAuth } from '../contexts/AuthContext';
import { useStore } from '../contexts/StoreContext';
import { formatINR } from '../utils/catalog';

const NAV_LINKS = [
  { to: '/explore', label: 'Lookbook' },
  { to: '/categories', label: 'Categories' },
  { to: '/collections', label: 'Collections' },
  { to: '/compare', label: 'Compare' },
  { to: '/wishlist', label: 'Wishlist' },
];

export function Navbar() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, isAdmin } = useAuth();
  const { settings, products, categories } = useStore();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const searchContainerRef = useRef<HTMLDivElement | null>(null);

  const primaryActionPath = user ? (isAdmin ? '/admin' : '/profile') : '/login';
  const primaryActionLabel = user ? (isAdmin ? 'Admin Panel' : 'Account') : 'Sign In';

  useEffect(() => {
    setSearchOpen(false);
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
        setTimeout(() => searchInputRef.current?.focus(), 20);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!searchOpen) return;
    const onClickOutside = (e: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [searchOpen]);

  const liveSuggestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const published = products.filter((p) => p.status === 'published');
    if (!q) {
      return {
        products: published.slice(0, 4),
        categories: categories.slice(0, 3),
      };
    }
    const matchedProds = published
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.brand || '').toLowerCase().includes(q) ||
          (p.categoryName || p.categorySlug).toLowerCase().includes(q) ||
          p.platform.toLowerCase().includes(q),
      )
      .slice(0, 5);
    const matchedCats = categories
      .filter((c) => c.name.toLowerCase().includes(q))
      .slice(0, 3);
    return { products: matchedProds, categories: matchedCats };
  }, [products, categories, searchQuery]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    setSearchOpen(false);
    navigate(q ? `/products?q=${encodeURIComponent(q)}` : '/products');
  };

  return (
    <header className="sticky top-0 z-40 h-16 bg-[#FAF8F5]/95 border-b border-black/10">
      <div
        ref={searchContainerRef}
        className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4 relative"
      >
        {/* Zone 1: Single-line editorial wordmark */}
        <Link
          to="/"
          className="font-display text-xl font-semibold tracking-[0.14em] text-[#111111] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5532] rounded"
        >
          {settings.siteName || 'StyleAura'}
        </Link>

        {/* Zone 2: 5 concise single-line navigation links */}
        <nav
          aria-label="Primary Navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium"
        >
          {NAV_LINKS.map((link) => {
            const active = pathname === link.to || pathname.startsWith(`${link.to}/`);
            return (
              <Link
                key={link.to}
                to={link.to}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                  active
                    ? 'text-[#111111] border-[#FF5532]'
                    : 'text-[#5C5852] border-transparent hover:text-[#111111] hover:border-black/25'
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        {/* Zone 3: Instant Search Trigger + 1 primary action */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setSearchOpen((prev) => {
                const next = !prev;
                if (next) setTimeout(() => searchInputRef.current?.focus(), 20);
                return next;
              });
            }}
            aria-label="Open instant catalog search"
            aria-expanded={searchOpen}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-[#F3F0EA] hover:bg-[#E7E2D8] border border-black/10 text-xs font-medium text-[#111111] transition-colors whitespace-nowrap"
          >
            <Search className="w-3.5 h-3.5 text-[#5C5852]" />
            <span className="hidden lg:inline">Search</span>
            <kbd className="hidden lg:inline-block px-1.5 py-0.5 rounded bg-white border border-black/10 text-[10px] font-mono text-[#78746E]">
              ⌘K
            </kbd>
          </button>

          <Link
            to={primaryActionPath}
            className="hidden sm:inline-flex items-center justify-center px-4 py-2 rounded-lg bg-[#111111] hover:bg-[#FF5532] text-xs font-semibold text-[#FAF8F5] transition-colors whitespace-nowrap shrink-0"
          >
            {primaryActionLabel}
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-lg bg-[#F3F0EA] border border-black/10 text-[#111111]"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Instant Live Search Popover */}
        {searchOpen && (
          <div
            role="dialog"
            aria-label="Instant catalog search"
            className="absolute right-4 sm:right-6 top-full mt-2 w-[calc(100vw-2rem)] sm:w-[460px] rounded-xl bg-white border border-black/15 shadow-2xl overflow-hidden z-50"
          >
            <form onSubmit={handleSearchSubmit} className="p-3 border-b border-black/10 flex items-center gap-2">
              <Search className="w-4 h-4 text-[#78746E] shrink-0" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search products, brands, or Amazon / Flipkart..."
                aria-label="Instant catalog search input"
                className="flex-1 bg-transparent text-sm text-[#111111] placeholder:text-[#78746E] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search query"
                  className="p-1 rounded text-[#78746E] hover:text-[#111111]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-[#111111] hover:bg-[#FF5532] text-xs font-semibold text-white transition-colors whitespace-nowrap"
              >
                Go
              </button>
            </form>

            <div className="max-h-[380px] overflow-y-auto divide-y divide-black/10">
              {liveSuggestions.products.length > 0 ? (
                <div className="p-2">
                  <p className="px-2 py-1 text-[11px] font-medium text-[#78746E]">
                    {searchQuery.trim() ? 'Matching Products' : 'Featured Picks'}
                  </p>
                  <div className="space-y-1">
                    {liveSuggestions.products.map((prod) => (
                      <Link
                        key={prod.id}
                        to={`/products/${prod.slug}`}
                        onClick={() => setSearchOpen(false)}
                        className="flex items-center gap-3 p-2 rounded-lg hover:bg-[#FAF8F5] transition-colors"
                      >
                        <SafeImage
                          src={prod.mainThumbnailUrl || prod.mainImageUrl}
                          alt={prod.name}
                          className="w-11 h-11 rounded-md object-cover bg-[#EDE9E0] shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-[#111111] truncate">
                            {prod.name}
                          </p>
                          <p className="text-[11px] text-[#5C5852] truncate">
                            {prod.brand ? `${prod.brand} · ` : ''}
                            {prod.platform}
                          </p>
                        </div>
                        <span className="text-xs font-mono font-semibold text-[#111111] tabular-nums shrink-0">
                          {formatINR(prod.currentPrice)}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="p-6 text-center text-xs text-[#5C5852]">
                  No direct matches for "{searchQuery}". Try Style Finder AI below.
                </div>
              )}

              {liveSuggestions.categories.length > 0 && (
                <div className="p-2.5 bg-[#FAF8F5]">
                  <p className="px-1.5 pb-1.5 text-[11px] font-medium text-[#78746E]">
                    Departments
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {liveSuggestions.categories.map((cat) => (
                      <Link
                        key={cat.id}
                        to={`/categories/${cat.slug}`}
                        onClick={() => setSearchOpen(false)}
                        className="px-2.5 py-1 rounded-md bg-white border border-black/10 text-xs font-medium text-[#111111] hover:border-[#FF5532] transition-colors"
                      >
                        {cat.name}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="p-2.5 bg-[#F3F0EA] border-t border-black/10 flex items-center justify-between gap-2 text-xs">
              <Link
                to={
                  searchQuery.trim()
                    ? `/products?q=${encodeURIComponent(searchQuery.trim())}`
                    : '/products'
                }
                onClick={() => setSearchOpen(false)}
                className="inline-flex items-center gap-1 font-semibold text-[#111111] hover:text-[#FF5532]"
              >
                <span>View all results</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <Link
                to={
                  searchQuery.trim()
                    ? `/style-finder?q=${encodeURIComponent(searchQuery.trim())}`
                    : '/style-finder'
                }
                onClick={() => setSearchOpen(false)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#111111] hover:bg-[#FF5532] text-white font-semibold transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-3 h-3" />
                <span>Ask Style Finder AI</span>
              </Link>
            </div>
          </div>
        )}
      </div>

      {mobileOpen && (
        <div className="md:hidden bg-[#FAF8F5] border-b border-black/10 px-4 py-4 space-y-2">
          <nav aria-label="Mobile Navigation" className="flex flex-col gap-1">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                onClick={() => setMobileOpen(false)}
                className="px-3 py-2.5 rounded-lg text-sm font-medium text-[#111111] hover:bg-[#F3F0EA]"
              >
                {link.label}
              </Link>
            ))}
            <Link
              to="/style-finder"
              onClick={() => setMobileOpen(false)}
              className="px-3 py-2.5 rounded-lg text-sm font-medium text-[#FF5532] hover:bg-[#F3F0EA]"
            >
              Style Finder AI
            </Link>
            <Link
              to="/products"
              onClick={() => setMobileOpen(false)}
              className="px-3 py-2.5 rounded-lg text-sm font-medium text-[#111111] hover:bg-[#F3F0EA]"
            >
              All Products
            </Link>
            <Link
              to="/search"
              onClick={() => setMobileOpen(false)}
              className="px-3 py-2.5 rounded-lg text-sm font-medium text-[#111111] hover:bg-[#F3F0EA]"
            >
              Search
            </Link>
            <Link
              to={primaryActionPath}
              onClick={() => setMobileOpen(false)}
              className="mt-2 inline-flex items-center justify-center px-4 py-2.5 rounded-lg bg-[#FF5532] text-sm font-semibold text-white"
            >
              {primaryActionLabel}
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}
