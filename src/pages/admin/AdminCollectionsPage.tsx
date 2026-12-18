import { useEffect, useState } from 'react';
import { Edit, Plus, Trash2, Upload } from 'lucide-react';
import { SafeImage } from '../../components/ui/SafeImage';
import { useStore } from '../../contexts/StoreContext';
import {
  deleteCollectionById,
  fetchAdminProducts,
  fetchCollections,
  saveCollection,
} from '../../services/firestoreService';
import { uploadProductImage } from '../../services/mediaService';
import type { Collection, Product } from '../../types';
import { slugify } from '../../utils/catalog';
import { AdminLayout } from './AdminLayout';

export function AdminCollectionsPage() {
  const { refreshCatalog } = useStore();
  const [collections, setCollections] = useState<Collection[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [productIds, setProductIds] = useState<string[]>([]);
  const [isVisible, setIsVisible] = useState(true);
  const [sortOrder, setSortOrder] = useState(1);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    const [cols, prods] = await Promise.all([
      fetchCollections(true),
      fetchAdminProducts(),
    ]);
    setCollections(cols);
    setProducts(prods);
  };

  useEffect(() => {
    void load();
  }, []);

  const resetForm = () => {
    setEditingId(undefined);
    setName('');
    setSlug('');
    setDescription('');
    setImageUrl('');
    setProductIds([]);
    setIsVisible(true);
    setSortOrder(collections.length + 1);
    setError('');
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setUploading(true);
    try {
      const res = await uploadProductImage(file, 'collections');
      setImageUrl(res.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Collection image upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const toggleProductMember = (pid: string) => {
    setProductIds((prev) =>
      prev.includes(pid) ? prev.filter((id) => id !== pid) : [...prev, pid],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploading) {
      setError('Please wait for the cover image upload to finish before saving.');
      return;
    }
    if (!name.trim()) return;
    setError('');
    setSaving(true);
    try {
      await saveCollection(
        {
          name: name.trim(),
          slug: slug.trim() || slugify(name),
          description,
          imageUrl,
          productIds,
          isVisible,
          sortOrder: Number(sortOrder),
        },
        editingId,
      );
      resetForm();
      await Promise.all([load(), refreshCatalog()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save collection.');
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (col: Collection) => {
    setEditingId(col.id);
    setName(col.name);
    setSlug(col.slug);
    setDescription(col.description || '');
    setImageUrl(col.imageUrl || '');
    setProductIds(col.productIds || []);
    setIsVisible(col.isVisible);
    setSortOrder(col.sortOrder ?? 1);
    setError('');
  };

  return (
    <AdminLayout>
      <div className="space-y-8">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#111111]">
            Collection Management
          </h1>
          <p className="text-sm text-[#5C5852] mt-1">
            Curate seasonal edits, trending groupings, and featured product collections.
          </p>
        </div>

        {error && (
          <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {error}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="rounded-xl bg-white border border-black/10 p-6 space-y-5"
        >
          <h2 className="font-display text-base font-semibold text-[#111111]">
            {editingId ? 'Edit Collection' : 'Create Collection'}
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="col-name" className="block text-xs font-medium text-[#5C5852] mb-1">
                Collection Name *
              </label>
              <input
                id="col-name"
                type="text"
                required
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (!editingId) setSlug(slugify(e.target.value));
                }}
                className="w-full px-3 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111] focus:outline-none focus:border-[#FF5532]"
              />
            </div>

            <div>
              <label htmlFor="col-slug" className="block text-xs font-medium text-[#5C5852] mb-1">
                Slug
              </label>
              <input
                id="col-slug"
                type="text"
                value={slug}
                onChange={(e) => setSlug(slugify(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111] font-mono focus:outline-none focus:border-[#FF5532]"
              />
            </div>

            <div>
              <label htmlFor="col-order" className="block text-xs font-medium text-[#5C5852] mb-1">
                Sort Order
              </label>
              <input
                id="col-order"
                type="number"
                value={sortOrder}
                onChange={(e) => setSortOrder(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111] font-mono focus:outline-none focus:border-[#FF5532]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="col-desc" className="block text-xs font-medium text-[#5C5852] mb-1">
              Description
            </label>
            <textarea
              id="col-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111] focus:outline-none focus:border-[#FF5532]"
            />
          </div>

          <div>
            <p className="text-xs font-medium text-[#5C5852] mb-2">
              Assign Products ({productIds.length} selected)
            </p>
            {products.length === 0 ? (
              <p className="text-xs text-[#78746E]">
                No products stored in Firestore yet. Create or seed products from the Dashboard first.
              </p>
            ) : (
              <div className="max-h-52 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2 p-3 rounded-lg bg-[#FAF8F5] border border-black/10">
                {products.map((prod) => {
                  const checked = productIds.includes(prod.id);
                  return (
                    <label
                      key={prod.id}
                      className="flex items-center gap-2.5 p-2 rounded-md hover:bg-[#F3F0EA] cursor-pointer text-xs text-[#111111]"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleProductMember(prod.id)}
                        className="accent-[#FF5532]"
                      />
                      <span className="truncate">{prod.name}</span>
                      <span className="ml-auto font-mono text-[#78746E] shrink-0">
                        {prod.platform}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <div className="flex items-center gap-4">
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#F3F0EA] hover:bg-[#EDE9E0] border border-black/10 cursor-pointer text-xs font-medium text-[#111111] transition-colors">
                <Upload className="w-4 h-4 text-[#FF5532]" />
                <span>{uploading ? 'Uploading...' : 'Upload Cover Image'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleUpload}
                  className="sr-only"
                />
              </label>

              {imageUrl && (
                <SafeImage
                  src={imageUrl}
                  alt={name || 'Collection cover'}
                  className="w-12 h-10 rounded object-cover border border-black/10 bg-[#EDE9E0]"
                />
              )}

              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#111111] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isVisible}
                  onChange={(e) => setIsVisible(e.target.checked)}
                  className="accent-[#FF5532]"
                />
                <span>Visible on Storefront</span>
              </label>
            </div>

            <div className="flex items-center gap-2">
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-4 py-2 rounded-lg bg-[#F3F0EA] border border-black/10 text-xs font-medium text-[#111111] hover:bg-[#EDE9E0]"
                >
                  Cancel
                </button>
              )}
              <button
                type="submit"
                disabled={saving || uploading}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#FF5532] hover:bg-[#E24322] text-xs font-semibold text-white whitespace-nowrap transition-colors disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                <span>{editingId ? 'Update Collection' : 'Create Collection'}</span>
              </button>
            </div>
          </div>
        </form>

        <div className="rounded-xl bg-white border border-black/10 divide-y divide-black/10">
          {collections.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#5C5852]">
              No collections stored in Firestore yet.
            </div>
          ) : (
            collections.map((col) => (
              <div key={col.id} className="p-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <SafeImage
                    src={col.imageUrl}
                    alt={col.name}
                    fallbackTitle={col.name}
                    className="w-14 h-12 rounded-lg object-cover bg-[#EDE9E0] border border-black/10 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#111111] truncate">{col.name}</p>
                    <p className="text-xs text-[#5C5852] font-mono">
                      {col.productIds.length} items · order {col.sortOrder} ·{' '}
                      {col.isVisible ? 'visible' : 'hidden'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEdit(col)}
                    aria-label={`Edit ${col.name}`}
                    className="p-2 rounded-lg bg-[#F3F0EA] text-[#111111] hover:bg-[#EDE9E0] transition-colors"
                  >
                    <Edit className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteCollectionById(col.id, col.name);
                      await Promise.all([load(), refreshCatalog()]);
                    }}
                    aria-label={`Delete ${col.name}`}
                    className="p-2 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </AdminLayout>
  );
}
