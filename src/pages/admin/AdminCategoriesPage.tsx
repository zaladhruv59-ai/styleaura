import { useEffect, useState } from 'react';
import { Edit, Plus, Trash2, Upload } from 'lucide-react';
import { SafeImage } from '../../components/ui/SafeImage';
import { useStore } from '../../contexts/StoreContext';
import {
  deleteCategoryById,
  fetchCategories,
  saveCategory,
} from '../../services/firestoreService';
import { uploadProductImage } from '../../services/mediaService';
import type { Category, EnvironmentPreset } from '../../types';
import { slugify } from '../../utils/catalog';
import { AdminLayout } from './AdminLayout';

const ENV_OPTIONS: EnvironmentPreset[] = [
  'cyber-atelier',
  'quantum-lab',
  'atelier-noir',
  'obsidian-tailor',
  'culinary-vault',
  'violet-prism',
  'kinetic-track',
  'aurora-prism',
  'gilded-vault',
  'pulse-grid',
  'nebula-loft',
];

export function AdminCategoriesPage() {
  const { refreshCatalog } = useStore();
  const [categories, setCategories] = useState<Category[]>([]);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [environmentPreset, setEnvironmentPreset] =
    useState<EnvironmentPreset>('cyber-atelier');
  const [accentColor, setAccentColor] = useState('#FF5532');
  const [isVisible, setIsVisible] = useState(true);
  const [sortOrder, setSortOrder] = useState(1);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    const list = await fetchCategories(true);
    setCategories(list);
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
    setThumbnailUrl('');
    setEnvironmentPreset('cyber-atelier');
    setAccentColor('#FF5532');
    setIsVisible(true);
    setSortOrder(categories.length + 1);
    setError('');
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setUploading(true);
    try {
      const res = await uploadProductImage(file, 'categories');
      setImageUrl(res.url);
      setThumbnailUrl(res.thumbnailUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Category image upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploading) {
      setError('Please wait for the image upload to finish before saving.');
      return;
    }
    if (!name.trim()) return;
    setError('');
    setSaving(true);
    try {
      await saveCategory(
        {
          name: name.trim(),
          slug: slug.trim() || slugify(name),
          description,
          imageUrl,
          thumbnailUrl: thumbnailUrl || imageUrl,
          environmentPreset,
          accentColor,
          isVisible,
          sortOrder: Number(sortOrder),
        },
        editingId,
      );
      resetForm();
      await Promise.all([load(), refreshCatalog()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save category.');
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (c: Category) => {
    setEditingId(c.id);
    setName(c.name);
    setSlug(c.slug);
    setDescription(c.description || '');
    setImageUrl(c.imageUrl || '');
    setThumbnailUrl(c.thumbnailUrl || '');
    setEnvironmentPreset(c.environmentPreset);
    setAccentColor(c.accentColor || '#FF5532');
    setIsVisible(c.isVisible);
    setSortOrder(c.sortOrder);
  };

  return (
    <AdminLayout>
      <div className="space-y-8">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#111111]">
            Category Management
          </h1>
          <p className="text-sm text-[#5C5852] mt-1">
            Configure shopping departments, editorial cover imagery, visibility order, and styling presets.
          </p>
        </div>

        {error && (
          <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {error}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="rounded-xl bg-white border border-black/10 p-6 space-y-4"
        >
          <h2 className="font-display text-base font-semibold text-[#111111]">
            {editingId ? 'Edit Category' : 'Add Category'}
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="cat-name" className="block text-xs font-medium text-[#5C5852] mb-1">
                Category Name *
              </label>
              <input
                id="cat-name"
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
              <label htmlFor="cat-slug" className="block text-xs font-medium text-[#5C5852] mb-1">
                Slug
              </label>
              <input
                id="cat-slug"
                type="text"
                value={slug}
                onChange={(e) => setSlug(slugify(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111] font-mono focus:outline-none focus:border-[#FF5532]"
              />
            </div>
            <div>
              <label htmlFor="cat-env" className="block text-xs font-medium text-[#5C5852] mb-1">
                Editorial Tone Preset
              </label>
              <select
                id="cat-env"
                value={environmentPreset}
                onChange={(e) =>
                  setEnvironmentPreset(e.target.value as EnvironmentPreset)
                }
                className="w-full px-3 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111] focus:outline-none focus:border-[#FF5532]"
              >
                {ENV_OPTIONS.map((env) => (
                  <option key={env} value={env}>
                    {env}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
            <div className="md:col-span-2">
              <label htmlFor="cat-desc" className="block text-xs font-medium text-[#5C5852] mb-1">
                Description
              </label>
              <input
                id="cat-desc"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111] focus:outline-none focus:border-[#FF5532]"
              />
            </div>
            <div>
              <label htmlFor="cat-order" className="block text-xs font-medium text-[#5C5852] mb-1">
                Sort Order
              </label>
              <input
                id="cat-order"
                type="number"
                value={sortOrder}
                onChange={(e) => setSortOrder(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111] font-mono focus:outline-none focus:border-[#FF5532]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <div className="flex items-center gap-4">
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#F3F0EA] hover:bg-[#EDE9E0] border border-black/10 cursor-pointer text-xs font-medium text-[#111111] transition-colors">
                <Upload className="w-4 h-4 text-[#FF5532]" />
                <span>{uploading ? 'Uploading...' : 'Upload Image'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleUpload}
                  className="sr-only"
                />
              </label>

              {imageUrl && (
                <SafeImage
                  src={thumbnailUrl || imageUrl}
                  alt={name || 'Category preview'}
                  className="w-12 h-12 rounded-lg object-cover border border-black/10 bg-[#EDE9E0]"
                />
              )}

              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#111111] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isVisible}
                  onChange={(e) => setIsVisible(e.target.checked)}
                  className="accent-[#FF5532]"
                />
                <span>Visible</span>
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
                <span>{editingId ? 'Update Category' : 'Create Category'}</span>
              </button>
            </div>
          </div>
        </form>

        <div className="rounded-xl bg-white border border-black/10 divide-y divide-black/10">
          {categories.map((cat) => (
            <div key={cat.id} className="p-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <SafeImage
                  src={cat.thumbnailUrl || cat.imageUrl}
                  alt={cat.name}
                  className="w-12 h-12 rounded-lg object-cover bg-[#EDE9E0] border border-black/10 shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#111111] truncate">{cat.name}</p>
                  <p className="text-xs text-[#5C5852] font-mono">
                    {cat.environmentPreset} · order {cat.sortOrder} · {cat.isVisible ? 'visible' : 'hidden'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => startEdit(cat)}
                  aria-label={`Edit ${cat.name}`}
                  className="p-2 rounded-lg bg-[#F3F0EA] text-[#111111] hover:bg-[#EDE9E0] transition-colors"
                >
                  <Edit className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteCategoryById(cat.id, cat.name);
                    await Promise.all([load(), refreshCatalog()]);
                  }}
                  aria-label={`Delete ${cat.name}`}
                  className="p-2 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </AdminLayout>
  );
}
