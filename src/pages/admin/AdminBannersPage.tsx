import { useEffect, useState } from 'react';
import { Edit, Plus, Trash2, Upload } from 'lucide-react';
import { SafeImage } from '../../components/ui/SafeImage';
import { useStore } from '../../contexts/StoreContext';
import {
  deleteBannerById,
  fetchBanners,
  saveBanner,
} from '../../services/firestoreService';
import { uploadProductImage } from '../../services/mediaService';
import type { Banner } from '../../types';
import { isValidPersistedImageUrl } from '../../utils/catalog';
import { AdminLayout } from './AdminLayout';

export function AdminBannersPage() {
  const { refreshCatalog } = useStore();
  const [banners, setBanners] = useState<Banner[]>([]);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [destinationUrl, setDestinationUrl] = useState('/products');
  const [ctaLabel, setCtaLabel] = useState('Explore');
  const [isActive, setIsActive] = useState(true);
  const [sortOrder, setSortOrder] = useState(1);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    const list = await fetchBanners(true);
    setBanners(list);
  };

  useEffect(() => {
    void load();
  }, []);

  const resetForm = () => {
    setEditingId(undefined);
    setTitle('');
    setSubtitle('');
    setDescription('');
    setImageUrl('');
    setDestinationUrl('/products');
    setCtaLabel('Explore');
    setIsActive(true);
    setSortOrder(banners.length + 1);
    setError('');
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setUploading(true);
    try {
      const res = await uploadProductImage(file, 'banners');
      if (!isValidPersistedImageUrl(res.url)) {
        throw new Error('Upload finished without a valid image URL.');
      }
      setImageUrl(res.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Banner upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploading) {
      setError('Please wait for the banner image upload to finish before saving.');
      return;
    }
    setError('');
    if (!title.trim()) {
      setError('Banner title is required.');
      return;
    }
    if (!isValidPersistedImageUrl(imageUrl)) {
      setError('Please upload a banner image.');
      return;
    }
    setSaving(true);
    try {
      await saveBanner(
        {
          title: title.trim(),
          subtitle: subtitle.trim(),
          description: description.trim(),
          imageUrl,
          destinationUrl: destinationUrl.trim() || '/products',
          ctaLabel: ctaLabel.trim() || 'Explore',
          isActive,
          sortOrder: Number(sortOrder),
        },
        editingId,
      );
      resetForm();
      await Promise.all([load(), refreshCatalog()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save banner.');
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (banner: Banner) => {
    setEditingId(banner.id);
    setTitle(banner.title);
    setSubtitle(banner.subtitle || '');
    setDescription(banner.description || '');
    setImageUrl(banner.imageUrl);
    setDestinationUrl(banner.destinationUrl);
    setCtaLabel(banner.ctaLabel || 'Explore');
    setIsActive(banner.isActive);
    setSortOrder(banner.sortOrder ?? 1);
    setError('');
  };

  const toggleActive = async (banner: Banner) => {
    await saveBanner(
      {
        title: banner.title,
        subtitle: banner.subtitle,
        description: banner.description,
        imageUrl: banner.imageUrl,
        destinationUrl: banner.destinationUrl,
        ctaLabel: banner.ctaLabel,
        isActive: !banner.isActive,
        sortOrder: banner.sortOrder,
      },
      banner.id,
    );
    await Promise.all([load(), refreshCatalog()]);
  };

  return (
    <AdminLayout>
      <div className="space-y-8">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#111111]">
            Promotional Banners
          </h1>
          <p className="text-sm text-[#5C5852] mt-1">
            Manage editorial campaign banners, seasonal hero promotions, and destination routes.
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
            {editingId ? 'Edit Banner' : 'Create Banner'}
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="ban-title" className="block text-xs font-medium text-[#5C5852] mb-1">
                Headline *
              </label>
              <input
                id="ban-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111] focus:outline-none focus:border-[#FF5532]"
              />
            </div>

            <div>
              <label htmlFor="ban-sub" className="block text-xs font-medium text-[#5C5852] mb-1">
                Subtitle
              </label>
              <input
                id="ban-sub"
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111] focus:outline-none focus:border-[#FF5532]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="ban-dest" className="block text-xs font-medium text-[#5C5852] mb-1">
                Destination URL *
              </label>
              <input
                id="ban-dest"
                type="text"
                required
                value={destinationUrl}
                onChange={(e) => setDestinationUrl(e.target.value)}
                placeholder="/collections/featured"
                className="w-full px-3 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111] font-mono focus:outline-none focus:border-[#FF5532]"
              />
            </div>

            <div>
              <label htmlFor="ban-cta" className="block text-xs font-medium text-[#5C5852] mb-1">
                CTA Button Label
              </label>
              <input
                id="ban-cta"
                type="text"
                value={ctaLabel}
                onChange={(e) => setCtaLabel(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111] focus:outline-none focus:border-[#FF5532]"
              />
            </div>

            <div>
              <label htmlFor="ban-order" className="block text-xs font-medium text-[#5C5852] mb-1">
                Sort Order
              </label>
              <input
                id="ban-order"
                type="number"
                value={sortOrder}
                onChange={(e) => setSortOrder(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111] font-mono focus:outline-none focus:border-[#FF5532]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="ban-desc" className="block text-xs font-medium text-[#5C5852] mb-1">
              Campaign Description
            </label>
            <textarea
              id="ban-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111] focus:outline-none focus:border-[#FF5532]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <div className="flex items-center gap-4">
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#F3F0EA] hover:bg-[#EDE9E0] border border-black/10 cursor-pointer text-xs font-medium text-[#111111] transition-colors">
                <Upload className="w-4 h-4 text-[#FF5532]" />
                <span>{uploading ? 'Uploading...' : 'Upload Banner Image *'}</span>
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
                  alt={title || 'Banner preview'}
                  className="w-16 h-10 rounded object-cover border border-black/10 bg-[#EDE9E0]"
                />
              )}

              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#111111] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="accent-[#FF5532]"
                />
                <span>Active Campaign</span>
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
                <span>{editingId ? 'Update Banner' : 'Publish Banner'}</span>
              </button>
            </div>
          </div>
        </form>

        <div className="rounded-xl bg-white border border-black/10 divide-y divide-black/10">
          {banners.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#5C5852]">
              No banners stored in Firestore yet.
            </div>
          ) : (
            banners.map((ban) => (
              <div
                key={ban.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <SafeImage
                    src={ban.imageUrl}
                    alt={ban.title}
                    fallbackTitle={ban.title}
                    className="w-20 h-12 rounded-lg object-cover bg-[#EDE9E0] border border-black/10 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#111111] truncate">{ban.title}</p>
                    <p className="text-xs text-[#5C5852] font-mono truncate">
                      {ban.destinationUrl} · {ban.isActive ? 'active' : 'inactive'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void toggleActive(ban)}
                    className="px-3 py-1.5 rounded-lg bg-[#F3F0EA] text-xs font-medium text-[#111111] hover:bg-[#EDE9E0] transition-colors whitespace-nowrap"
                  >
                    {ban.isActive ? 'Deactivate' : 'Activate'}
                  </button>
                  <button
                    type="button"
                    onClick={() => startEdit(ban)}
                    aria-label={`Edit ${ban.title}`}
                    className="p-2 rounded-lg bg-[#F3F0EA] text-[#111111] hover:bg-[#EDE9E0] transition-colors"
                  >
                    <Edit className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteBannerById(ban.id, ban.title);
                      await Promise.all([load(), refreshCatalog()]);
                    }}
                    aria-label={`Delete ${ban.title}`}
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
