import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FolderPlus, Heart, Layers, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { DisclosureStrip } from '../components/compliance/DisclosureStrip';
import { SafeImage } from '../components/ui/SafeImage';
import { useAuth } from '../contexts/AuthContext';
import { useStore } from '../contexts/StoreContext';
import { recommendPersonalizedProducts } from '../utils/recommendations';

export function WishlistPage() {
  const { user } = useAuth();
  const {
    wishlistIds,
    products,
    userCollections,
    createStyleCollection,
    renameStyleCollection,
    deleteStyleCollection,
    toggleProductInStyleCollection,
  } = useStore();

  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [creating, setCreating] = useState(false);
  const [activeCollectionId, setActiveCollectionId] = useState<string>('ALL');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');

  const savedProducts = useMemo(
    () => products.filter((p) => wishlistIds.includes(p.id)),
    [products, wishlistIds],
  );

  const activeCollection = useMemo(
    () => userCollections.find((c) => c.id === activeCollectionId) || null,
    [userCollections, activeCollectionId],
  );

  const displayedProducts = useMemo(() => {
    if (!activeCollection) return savedProducts;
    return products.filter((p) => activeCollection.productIds.includes(p.id));
  }, [activeCollection, savedProducts, products]);

  const recommended = useMemo(
    () => recommendPersonalizedProducts(products, wishlistIds, userCollections, { limit: 3 }),
    [products, wishlistIds, userCollections],
  );

  const handleCreateCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    try {
      const created = await createStyleCollection(newName, newDesc);
      setNewName('');
      setNewDesc('');
      setActiveCollectionId(created.id);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 text-[#111111] space-y-12">
      <div className="pb-6 border-b border-black/10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#FF5532] mb-1.5">Saved Items &amp; Boards</p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#111111]">
            Wishlist &amp; Personal Style Collections
          </h1>
          <p className="text-sm text-[#5C5852] mt-1">
            {savedProducts.length} saved {savedProducts.length === 1 ? 'item' : 'items'} ·{' '}
            {userCollections.length} personal style{' '}
            {userCollections.length === 1 ? 'collection' : 'collections'}
            {user ? ' (synced to your account)' : ' (saved in browser)'}
          </p>
        </div>
        <Link
          to="/products"
          className="text-sm font-semibold text-[#111111] hover:text-[#FF5532]"
        >
          Discover More →
        </Link>
      </div>

      <DisclosureStrip compact />

      {/* Personal Style Collections Manager */}
      <section className="rounded-xl bg-[#F3F0EA] border border-black/10 p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#FF5532] mb-1 inline-flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" />
              <span>Your Style Boards</span>
            </p>
            <h2 className="font-display text-xl font-semibold text-[#111111]">
              Organise favourite finds into custom collections
            </h2>
          </div>

          <form onSubmit={handleCreateCollection} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              required
              maxLength={80}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="New collection name (e.g. Desk Upgrade)"
              aria-label="New style collection name"
              className="px-3.5 py-2 rounded-lg bg-white border border-black/15 text-xs text-[#111111] placeholder:text-[#78746E] min-w-[220px] focus:outline-none focus:border-[#FF5532]"
            />
            <input
              type="text"
              maxLength={200}
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Note (optional)"
              aria-label="New style collection note"
              className="px-3 py-2 rounded-lg bg-white border border-black/15 text-xs text-[#111111] placeholder:text-[#78746E] w-44 focus:outline-none focus:border-[#FF5532]"
            />
            <button
              type="submit"
              disabled={creating}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#111111] hover:bg-[#FF5532] text-xs font-semibold text-white transition-colors whitespace-nowrap disabled:opacity-50"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>Create Collection</span>
            </button>
          </form>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <button
            type="button"
            onClick={() => setActiveCollectionId('ALL')}
            className={`text-left rounded-xl p-4 border transition-colors ${
              activeCollectionId === 'ALL'
                ? 'bg-[#111111] text-white border-[#111111]'
                : 'bg-white text-[#111111] border-black/10 hover:border-black/25'
            }`}
          >
            <p className="text-xs font-mono opacity-75 mb-1">All Saved</p>
            <p className="font-display text-lg font-semibold">Saved Wishlist</p>
            <p className="text-xs opacity-75 mt-1">{savedProducts.length} items</p>
          </button>

          {userCollections.map((col) => {
            const isSelected = activeCollectionId === col.id;
            const thumbs = col.productIds
              .map((pid) => products.find((p) => p.id === pid))
              .filter((p): p is (typeof products)[number] => Boolean(p))
              .slice(0, 3);

            return (
              <div
                key={col.id}
                className={`rounded-xl p-4 border transition-colors flex flex-col justify-between gap-3 ${
                  isSelected
                    ? 'bg-[#111111] text-white border-[#111111]'
                    : 'bg-white text-[#111111] border-black/10'
                }`}
              >
                {editingId === col.id ? (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      await renameStyleCollection(col.id, editName);
                      setEditingId(null);
                    }}
                    className="flex items-center gap-1.5"
                  >
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="flex-1 px-2 py-1 rounded bg-white text-[#111111] text-xs border border-black/20"
                    />
                    <button
                      type="submit"
                      className="px-2 py-1 rounded bg-[#FF5532] text-white text-xs font-semibold"
                    >
                      Save
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => setActiveCollectionId(col.id)}
                    className="text-left"
                  >
                    <p className="text-xs font-mono opacity-75 mb-1">
                      {col.productIds.length} items
                    </p>
                    <p className="font-display text-lg font-semibold leading-tight">
                      {col.name}
                    </p>
                    {col.description && (
                      <p className="text-xs opacity-75 mt-1 line-clamp-1">
                        {col.description}
                      </p>
                    )}
                  </button>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-current/15">
                  <div className="flex -space-x-2">
                    {thumbs.map((t) => (
                      <SafeImage
                        key={t.id}
                        src={t.mainThumbnailUrl || t.mainImageUrl}
                        alt={t.name}
                        className="w-7 h-7 rounded-full object-cover border border-white bg-[#EDE9E0]"
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(col.id);
                        setEditName(col.name);
                      }}
                      aria-label={`Rename ${col.name}`}
                      className="p-1.5 rounded hover:bg-black/10 opacity-75 hover:opacity-100"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (activeCollectionId === col.id) setActiveCollectionId('ALL');
                        void deleteStyleCollection(col.id);
                      }}
                      aria-label={`Delete ${col.name}`}
                      className="p-1.5 rounded hover:bg-[#FF5532]/20 text-[#FF5532]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Active View Grid */}
      <section className="space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-semibold text-[#111111]">
            {activeCollection ? activeCollection.name : 'Saved Wishlist'}
          </h2>
          {activeCollection && (
            <button
              type="button"
              onClick={() => setActiveCollectionId('ALL')}
              className="text-xs font-semibold text-[#FF5532] hover:underline"
            >
              Show all wishlist items
            </button>
          )}
        </div>

        {displayedProducts.length === 0 ? (
          <div className="rounded-xl bg-white border border-black/10 p-14 text-center max-w-xl mx-auto">
            <Heart className="w-8 h-8 text-[#FF5532] mx-auto mb-3" />
            <h3 className="font-display text-xl font-semibold text-[#111111] mb-2">
              {activeCollection
                ? `No items inside "${activeCollection.name}" yet`
                : 'Your wishlist is empty'}
            </h3>
            <p className="text-sm text-[#5C5852] mb-6">
              Save products while browsing or add saved wishlist items into your style collections.
            </p>
            <Link
              to="/products"
              className="inline-flex items-center px-5 py-2.5 rounded-lg bg-[#111111] hover:bg-[#FF5532] text-xs font-semibold text-white transition-colors"
            >
              Browse Catalog
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
            {displayedProducts.map((p) => (
              <div key={p.id} className="space-y-2">
                <ProductCard product={p} />
                {userCollections.length > 0 && (
                  <div className="rounded-lg bg-[#FAF8F5] border border-black/10 px-3 py-2 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-medium text-[#5C5852] mr-1">
                      Collections:
                    </span>
                    {userCollections.map((col) => {
                      const inCol = col.productIds.includes(p.id);
                      return (
                        <button
                          key={col.id}
                          type="button"
                          onClick={() => void toggleProductInStyleCollection(col.id, p.id)}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                            inCol
                              ? 'bg-[#111111] text-white'
                              : 'bg-white border border-black/15 text-[#5C5852] hover:text-[#111111]'
                          }`}
                        >
                          <Plus className={`w-3 h-3 ${inCol ? 'rotate-45' : ''}`} />
                          <span>{col.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Personalized Recommendations */}
      {recommended.length > 0 && (
        <section className="pt-8 border-t border-black/10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
            <div>
              <p className="text-xs font-medium text-[#FF5532] mb-1 inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Smart Style &amp; Budget Picks</span>
              </p>
              <h2 className="font-display text-2xl font-semibold text-[#111111]">
                Recommended to complete your collections
              </h2>
            </div>
            <Link
              to="/style-finder"
              className="text-xs font-semibold text-[#111111] hover:text-[#FF5532]"
            >
              Ask Style Finder AI →
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {recommended.map(({ product, reasons }) => (
              <div key={product.id} className="space-y-2">
                <ProductCard product={product} />
                {reasons.length > 0 && (
                  <p className="text-xs text-[#5C5852] px-1">
                    {reasons.join(' · ')}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
