import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CheckCircle2, Edit, ExternalLink, Plus, Search, Trash2, Wrench } from 'lucide-react';
import { SafeImage } from '../../components/ui/SafeImage';
import { useStore } from '../../contexts/StoreContext';
import {
  deleteProductById,
  fetchAdminProductsPage,
  type FirestoreCursor,
  updateProductStatus,
} from '../../services/firestoreService';
import { deleteUploadedImage } from '../../services/mediaService';
import type { Product } from '../../types';
import { formatINR } from '../../utils/catalog';
import { AdminLayout } from './AdminLayout';

export function AdminProductsPage() {
  const location = useLocation();
  const savedNotice = (
    location.state as {
      savedProduct?: {
        name: string;
        slug: string;
        status: 'published' | 'draft';
        isEditing?: boolean;
      };
    } | null
  )?.savedProduct;
  const { refreshCatalog } = useStore();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [cursor, setCursor] = useState<FirestoreCursor>(null);
  const [hasMore, setHasMore] = useState(false);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const page = await fetchAdminProductsPage(25, null);
      setProducts(page.items);
      setCursor(page.nextCursor);
      setHasMore(page.hasMore);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load products.');
    } finally {
      setLoading(false);
    }
  };

  const handleLoadMore = async () => {
    if (!hasMore || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await fetchAdminProductsPage(25, cursor);
      setProducts((prev) => [...prev, ...page.items]);
      setCursor(page.nextCursor);
      setHasMore(page.hasMore);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load more products.');
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleToggleStatus = async (product: Product) => {
    const nextStatus = product.status === 'published' ? 'draft' : 'published';
    await updateProductStatus(product.id, product.name, nextStatus);
    setProducts((prev) =>
      prev.map((item) => (item.id === product.id ? { ...item, status: nextStatus } : item)),
    );
    await refreshCatalog();
  };

  const handleDelete = async (product: Product) => {
    await deleteProductById(product.id, product.name);
    if (product.mainImageUrl) {
      await deleteUploadedImage(product.mainImageUrl);
    }
    for (const img of product.galleryImages ?? []) {
      if (img.url) await deleteUploadedImage(img.url);
    }
    setProducts((prev) => prev.filter((item) => item.id !== product.id));
    await refreshCatalog();
  };

  const filtered = products.filter((p) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      p.name.toLowerCase().includes(q) ||
      p.platform.toLowerCase().includes(q) ||
      (p.brand ?? '').toLowerCase().includes(q)
    );
  });

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-semibold text-[#111111]">
              Product Management
            </h1>
            <p className="text-sm text-[#5C5852]">
              Add, edit, publish, unpublish, or remove products across Meesho, Amazon, and Flipkart.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/admin/audit"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#F3F0EA] hover:bg-[#E7E2D8] border border-black/10 text-xs font-semibold text-[#111111] w-fit whitespace-nowrap transition-colors"
            >
              <Wrench className="w-4 h-4" />
              <span>Link &amp; Image Audit</span>
            </Link>
            <Link
              to="/admin/products/new"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#FF5532] hover:bg-[#E24322] text-xs font-semibold text-white w-fit whitespace-nowrap transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>New Product</span>
            </Link>
          </div>
        </div>

        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-[#78746E] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter products..."
            aria-label="Filter admin products"
            className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-white border border-black/10 text-sm text-[#111111]"
          />
        </div>

        {savedNotice && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>
                <strong>{savedNotice.name}</strong> was{' '}
                {savedNotice.isEditing ? 'updated' : 'created'} as{' '}
                <strong>{savedNotice.status}</strong>.
              </span>
            </div>
            {savedNotice.status === 'published' && (
              <Link
                to={`/products/${savedNotice.slug}`}
                className="inline-flex items-center gap-1 font-semibold text-emerald-900 underline hover:text-[#FF5532]"
              >
                <span>View on Storefront</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>
        )}

        {error && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {error}
          </div>
        )}

        <div className="rounded-xl bg-white border border-black/10 overflow-hidden">
          {loading ? (
            <div className="p-8 text-sm text-[#5C5852]">Loading products...</div>
          ) : filtered.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm text-[#5C5852] mb-4">
                No products found in Firestore.
              </p>
              <Link
                to="/admin/products/new"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#FF5532] text-xs font-semibold text-white"
              >
                <Plus className="w-4 h-4" />
                <span>Create First Product</span>
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-black/10 text-xs text-[#5C5852]">
                    <th className="p-4">Product</th>
                    <th className="p-4">Platform</th>
                    <th className="p-4">Price</th>
                    <th className="p-4">Status</th>
                    <th className="p-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/10 text-sm">
                  {filtered.map((p) => (
                    <tr key={p.id} className="hover:bg-[#FAF8F5]">
                      <td className="p-4">
                        <div className="flex items-center gap-3">
                          <SafeImage
                            src={p.mainThumbnailUrl || p.mainImageUrl}
                            alt={p.name}
                            className="w-12 h-12 rounded-lg object-cover bg-[#EDE9E0] shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="font-medium text-[#111111] truncate max-w-[240px]">
                              {p.name}
                            </p>
                            <p className="text-xs text-[#5C5852]">
                              {p.categoryName || p.categorySlug}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="p-4 text-[#5C5852]">{p.platform}</td>
                      <td className="p-4 font-mono tabular-nums text-[#111111]">
                        {formatINR(p.currentPrice)}
                      </td>
                      <td className="p-4">
                        <button
                          type="button"
                          onClick={() => void handleToggleStatus(p)}
                          className={`px-2.5 py-1 rounded-md text-xs font-medium ${
                            p.status === 'published'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                        >
                          {p.status === 'published' ? 'Published' : 'Draft'}
                        </button>
                      </td>
                      <td className="p-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <Link
                            to={`/admin/products/${p.id}/edit`}
                            aria-label={`Edit ${p.name}`}
                            className="p-2 rounded-lg bg-[#F3F0EA] text-[#111111] hover:bg-[#E7E2D8]"
                          >
                            <Edit className="w-4 h-4" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => void handleDelete(p)}
                            aria-label={`Delete ${p.name}`}
                            className="p-2 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {hasMore && !loading && (
          <div className="flex justify-center">
            <button
              type="button"
              disabled={loadingMore}
              onClick={() => void handleLoadMore()}
              className="px-5 py-2.5 rounded-lg bg-white hover:bg-[#F3F0EA] border border-black/10 text-xs font-semibold text-[#111111] transition-colors disabled:opacity-60"
            >
              {loadingMore ? 'Loading more...' : 'Load More Products'}
            </button>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
