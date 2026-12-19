import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Loader2,
  Plus,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { SafeImage } from '../../components/ui/SafeImage';
import { useStore } from '../../contexts/StoreContext';
import {
  fetchCategories,
  fetchProductById,
  saveProduct,
} from '../../services/firestoreService';
import {
  deleteUploadedImage,
  uploadProductImage,
} from '../../services/mediaService';
import type {
  Category,
  ProductImageItem,
  ProductSpecification,
  ProductStatus,
  ProductVariant,
  RetailerOffer,
  ShoppingPlatform,
} from '../../types';
import { applyAffiliateTagToUrl } from '../../utils/affiliateTools';
import {
  calculateDiscountPercent,
  formatFirestoreErrorMessage,
  isValidPersistedImageUrl,
  MAX_PRODUCT_GALLERY_IMAGES,
  slugify,
  validateAffiliateUrl,
  validateImageUploadFile,
  validateProductPayloadForSave,
} from '../../utils/catalog';
import { AdminLayout } from './AdminLayout';

export function AdminProductFormPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { refreshCatalog, affiliatePartners } = useStore();
  const isEditing = Boolean(id);

  const [categories, setCategories] = useState<Category[]>([]);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [subcategory, setSubcategory] = useState('');
  const [brand, setBrand] = useState('');
  const [platform, setPlatform] = useState<ShoppingPlatform>('Amazon');
  const [currentPrice, setCurrentPrice] = useState('');
  const [originalPrice, setOriginalPrice] = useState('');
  const [rating, setRating] = useState('');
  const [reviewCount, setReviewCount] = useState('0');
  const [affiliateUrl, setAffiliateUrl] = useState('');
  const [lastPriceVerifiedAt, setLastPriceVerifiedAt] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [retailerOffers, setRetailerOffers] = useState<RetailerOffer[]>([]);
  const [tagNotice, setTagNotice] = useState('');
  const [modelUrl, setModelUrl] = useState('');
  const [status, setStatus] = useState<ProductStatus>('published');
  const [isFeatured, setIsFeatured] = useState(false);
  const [isTrending, setIsTrending] = useState(false);

  const [mainImageUrl, setMainImageUrl] = useState('');
  const [mainThumbnailUrl, setMainThumbnailUrl] = useState('');
  const [mainPreviewLocal, setMainPreviewLocal] = useState('');
  const [galleryImages, setGalleryImages] = useState<ProductImageItem[]>([]);
  const [specifications, setSpecifications] = useState<ProductSpecification[]>([]);
  const [variants, setVariants] = useState<ProductVariant[]>([]);

  const [loadingProduct, setLoadingProduct] = useState(Boolean(id));
  const [uploadingMain, setUploadingMain] = useState(false);
  const [mainUploadStatus, setMainUploadStatus] = useState<
    'idle' | 'uploading' | 'uploaded' | 'error'
  >('idle');
  const [mainUploadProgress, setMainUploadProgress] = useState(0);
  const [mainUploadError, setMainUploadError] = useState('');
  const [uploadingGallery, setUploadingGallery] = useState(false);
  const [galleryUploadProgress, setGalleryUploadProgress] = useState(0);
  const [galleryError, setGalleryError] = useState('');
  const [saving, setSaving] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [error, setError] = useState('');

  const latestMainUploadIdRef = useRef(0);
  const mainPreviewObjectUrlRef = useRef<string | null>(null);
  const initialSavedImageUrlRef = useRef<string | null>(null);
  const replacedSavedImageRef = useRef<string | null>(null);
  const errorAlertRef = useRef<HTMLDivElement | null>(null);

  const reportError = useCallback((msg: string) => {
    setError(msg);
    requestAnimationFrame(() => {
      errorAlertRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  }, []);

  const clearLocalMainPreview = useCallback(() => {
    if (mainPreviewObjectUrlRef.current) {
      URL.revokeObjectURL(mainPreviewObjectUrlRef.current);
      mainPreviewObjectUrlRef.current = null;
    }
    setMainPreviewLocal('');
  }, []);

  useEffect(() => {
    return () => {
      if (mainPreviewObjectUrlRef.current) {
        URL.revokeObjectURL(mainPreviewObjectUrlRef.current);
        mainPreviewObjectUrlRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoadingProduct(Boolean(id));
    void (async () => {
      try {
        const cats = await fetchCategories(true);
        if (!active) return;
        setCategories(cats);
        if (!isEditing && cats.length > 0) {
          setCategoryId(cats[0].id);
        }

        if (id) {
          const found = await fetchProductById(id);
          if (!active) return;
          if (found) {
            setName(found.name);
            setSlug(found.slug);
            setDescription(found.description || '');
            setCategoryId(found.categoryId);
            setSubcategory(found.subcategory || '');
            setBrand(found.brand || '');
            setPlatform(found.platform);
            setCurrentPrice(String(found.currentPrice));
            setOriginalPrice(found.originalPrice ? String(found.originalPrice) : '');
            setRating(found.rating ? String(found.rating) : '');
            setReviewCount(found.reviewCount ? String(found.reviewCount) : '0');
            setAffiliateUrl(found.affiliateUrl);
            setLastPriceVerifiedAt(
              found.lastPriceVerifiedAt || new Date().toISOString().slice(0, 10),
            );
            setRetailerOffers(found.retailerOffers || []);
            setModelUrl(found.modelUrl || '');
            setStatus(found.status);
            setIsFeatured(found.isFeatured);
            setIsTrending(found.isTrending);
            const existingImage = isValidPersistedImageUrl(found.mainImageUrl)
              ? found.mainImageUrl
              : '';
            const existingThumb =
              isValidPersistedImageUrl(found.mainThumbnailUrl) && found.mainThumbnailUrl
                ? found.mainThumbnailUrl
                : existingImage;
            initialSavedImageUrlRef.current = existingImage || null;
            replacedSavedImageRef.current = null;
            setMainImageUrl(existingImage);
            setMainThumbnailUrl(existingThumb);
            clearLocalMainPreview();
            setMainUploadStatus(existingImage ? 'uploaded' : 'idle');
            setMainUploadError('');
            setMainUploadProgress(0);
            setGalleryImages(found.galleryImages || []);
            setSpecifications(found.specifications || []);
            setVariants(found.variants || []);
          }
        } else {
          initialSavedImageUrlRef.current = null;
          replacedSavedImageRef.current = null;
        }
      } finally {
        if (active) {
          setLoadingProduct(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [clearLocalMainPreview, id, isEditing]);

  const handleMainImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const validation = validateImageUploadFile(file);
    if (!validation.valid) {
      const msg = validation.error || 'Please choose a valid JPG, PNG, or WEBP image.';
      clearLocalMainPreview();
      setMainUploadStatus('error');
      setMainUploadProgress(0);
      setMainUploadError(msg);
      setError(msg);
      return;
    }

    const uploadId = ++latestMainUploadIdRef.current;
    clearLocalMainPreview();
    const preview = URL.createObjectURL(file);
    mainPreviewObjectUrlRef.current = preview;
    setMainPreviewLocal(preview);
    setError('');
    setMainUploadError('');
    setMainUploadStatus('uploading');
    setMainUploadProgress(5);
    setUploadingMain(true);

    try {
      const prevUrl = mainImageUrl;
      const uploaded = await uploadProductImage(file, 'products', (pct) => {
        if (latestMainUploadIdRef.current === uploadId) {
          setMainUploadProgress(pct);
        }
      });

      if (latestMainUploadIdRef.current !== uploadId) {
        if (isValidPersistedImageUrl(uploaded.url)) {
          void deleteUploadedImage(uploaded.url);
        }
        return;
      }

      if (!isValidPersistedImageUrl(uploaded.url)) {
        throw new Error('Upload finished without a valid persistent image URL.');
      }

      const persistedUrl = uploaded.url.trim();
      const persistedThumb = isValidPersistedImageUrl(uploaded.thumbnailUrl)
        ? uploaded.thumbnailUrl.trim()
        : persistedUrl;

      setMainImageUrl(persistedUrl);
      setMainThumbnailUrl(persistedThumb);
      setMainUploadStatus('uploaded');
      setMainUploadProgress(100);
      setMainUploadError('');
      clearLocalMainPreview();

      if (prevUrl && prevUrl !== persistedUrl) {
        if (prevUrl === initialSavedImageUrlRef.current) {
          replacedSavedImageRef.current = prevUrl;
        } else {
          void deleteUploadedImage(prevUrl);
        }
      }
    } catch (err) {
      if (latestMainUploadIdRef.current !== uploadId) return;
      const msg = err instanceof Error ? err.message : 'Main image upload failed.';
      clearLocalMainPreview();
      setMainUploadStatus('error');
      setMainUploadProgress(0);
      setMainUploadError(msg);
      setError(msg);
    } finally {
      if (latestMainUploadIdRef.current === uploadId) {
        setUploadingMain(false);
      }
    }
  };

  const handleGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const remainingSlots = MAX_PRODUCT_GALLERY_IMAGES - galleryImages.length;
    if (remainingSlots <= 0) {
      const msg = `Gallery limit reached (${MAX_PRODUCT_GALLERY_IMAGES} images max). Remove an image to add another.`;
      setGalleryError(msg);
      reportError(msg);
      return;
    }

    const filesToUpload = files.slice(0, remainingSlots);
    if (files.length > remainingSlots) {
      setGalleryError(
        `Only ${remainingSlots} more gallery image${remainingSlots === 1 ? '' : 's'} can be added (max ${MAX_PRODUCT_GALLERY_IMAGES}).`,
      );
    }

    for (const f of filesToUpload) {
      const check = validateImageUploadFile(f);
      if (!check.valid) {
        const msg = `${f.name}: ${check.error || 'Unsupported file.'}`;
        setGalleryError(msg);
        reportError(msg);
        return;
      }
    }

    setError('');
    if (files.length <= remainingSlots) {
      setGalleryError('');
    }
    setUploadingGallery(true);
    setGalleryUploadProgress(5);
    try {
      const uploadedList: ProductImageItem[] = [];
      for (let i = 0; i < filesToUpload.length; i++) {
        const f = filesToUpload[i];
        const res = await uploadProductImage(f, 'product-gallery', (pct) => {
          const overall = Math.round(((i + pct / 100) / filesToUpload.length) * 100);
          setGalleryUploadProgress(overall);
        });
        if (!isValidPersistedImageUrl(res.url)) {
          throw new Error(`Upload for ${f.name} did not return a valid image URL.`);
        }
        uploadedList.push({
          url: res.url.trim(),
          thumbnailUrl: isValidPersistedImageUrl(res.thumbnailUrl)
            ? res.thumbnailUrl.trim()
            : res.url.trim(),
          alt: name || f.name,
        });
      }
      setGalleryImages((prev) => [...prev, ...uploadedList].slice(0, MAX_PRODUCT_GALLERY_IMAGES));
      setGalleryUploadProgress(100);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gallery upload failed.';
      setGalleryError(msg);
      reportError(msg);
    } finally {
      setUploadingGallery(false);
    }
  };

  const handleRemoveGalleryImage = async (index: number) => {
    const target = galleryImages[index];
    setGalleryImages((prev) => prev.filter((_, i) => i !== index));
    if (target?.url) {
      await deleteUploadedImage(target.url);
    }
  };

  const handleAutoTagPrimary = () => {
    const result = applyAffiliateTagToUrl(
      affiliateUrl,
      platform,
      affiliatePartners,
      true,
    );
    if (result.applied) {
      setAffiliateUrl(result.url);
    }
    setTagNotice(result.reason);
  };

  const handleAutoTagOffer = (index: number) => {
    const target = retailerOffers[index];
    if (!target) return;
    const result = applyAffiliateTagToUrl(
      target.affiliateUrl,
      target.platform,
      affiliatePartners,
      true,
    );
    if (result.applied) {
      setRetailerOffers((prev) =>
        prev.map((row, idx) => (idx === index ? { ...row, affiliateUrl: result.url } : row)),
      );
    }
    setTagNotice(result.reason);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loadingProduct) return;

    if (uploadingMain || uploadingGallery) {
      reportError('Please wait for image upload to finish before saving.');
      return;
    }

    if (!name.trim()) {
      reportError('Product name is required.');
      return;
    }

    if (!isValidPersistedImageUrl(mainImageUrl)) {
      const msg = mainUploadError || 'Please upload a main product photograph.';
      setMainUploadStatus('error');
      setMainUploadError(msg);
      reportError(msg);
      return;
    }

    setError('');

    const urlCheck = validateAffiliateUrl(affiliateUrl);
    if (!urlCheck.valid || !urlCheck.normalized) {
      reportError(urlCheck.error || 'Invalid affiliate URL.');
      return;
    }
    const cat = categories.find((c) => c.id === categoryId) || categories[0];
    if (!cat) {
      reportError('Please create at least one category in Admin Categories before saving products.');
      return;
    }

    const curr = Number(currentPrice);
    const orig = originalPrice ? Number(originalPrice) : undefined;
    const parsedRating = rating ? Number(rating) : undefined;
    const parsedReviewCount = reviewCount ? Number(reviewCount) : 0;
    if (!Number.isFinite(curr) || curr < 0) {
      reportError('Please enter a valid price.');
      return;
    }

    const cleanedOffers: RetailerOffer[] = [];
    for (let i = 0; i < retailerOffers.length; i++) {
      const offer = retailerOffers[i];
      if (!offer.affiliateUrl.trim()) continue;
      const check = validateAffiliateUrl(offer.affiliateUrl);
      if (!check.valid || !check.normalized) {
        reportError(`Additional Retailer Offer #${i + 1}: ${check.error || 'Invalid URL'}`);
        return;
      }
      cleanedOffers.push({
        platform: offer.platform,
        affiliateUrl: check.normalized,
        currentPrice: Number(offer.currentPrice) || curr,
        ...(typeof offer.originalPrice === 'number' && offer.originalPrice > 0
          ? { originalPrice: Number(offer.originalPrice) }
          : {}),
        ...(offer.note?.trim() ? { note: offer.note.trim() } : {}),
      });
    }

    const persistedMainImageUrl = mainImageUrl.trim();
    const persistedMainThumbnailUrl = isValidPersistedImageUrl(mainThumbnailUrl)
      ? mainThumbnailUrl.trim()
      : persistedMainImageUrl;
    const finalSlug = (slug.trim() || slugify(name)).slice(0, 200);
    const validGallery = galleryImages.filter((g) => isValidPersistedImageUrl(g.url));
    const validSpecs = specifications.filter((s) => s.label.trim() && s.value.trim());
    const validVariants = variants.filter((v) => v.name.trim() && v.options.length > 0);

    const payloadCheck = validateProductPayloadForSave({
      name: name.trim(),
      slug: finalSlug,
      description: description.trim(),
      categoryId: cat.id,
      categorySlug: cat.slug,
      categoryName: cat.name,
      subcategory: subcategory.trim(),
      brand: brand.trim(),
      currentPrice: curr,
      originalPrice: orig,
      rating: parsedRating,
      reviewCount: parsedReviewCount,
      mainImageUrl: persistedMainImageUrl,
      mainThumbnailUrl: persistedMainThumbnailUrl,
      galleryImages: validGallery,
      specifications: validSpecs,
      variants: validVariants,
      affiliateUrl: urlCheck.normalized,
      retailerOffers: cleanedOffers,
      modelUrl: modelUrl.trim(),
    });
    if (!payloadCheck.valid) {
      reportError(payloadCheck.error || 'Please review the product fields before saving.');
      return;
    }

    setSaving(true);
    try {
      await saveProduct(
        {
          name: name.trim(),
          slug: finalSlug,
          description: description.trim(),
          categoryId: cat.id,
          categorySlug: cat.slug,
          categoryName: cat.name,
          subcategory: subcategory.trim(),
          brand: brand.trim(),
          platform,
          currentPrice: curr,
          originalPrice: orig,
          discountPercent: calculateDiscountPercent(curr, orig),
          rating: parsedRating,
          reviewCount: parsedReviewCount,
          mainImageUrl: persistedMainImageUrl,
          mainThumbnailUrl: persistedMainThumbnailUrl,
          galleryImages: validGallery,
          specifications: validSpecs,
          variants: validVariants,
          affiliateUrl: urlCheck.normalized,
          retailerOffers: cleanedOffers,
          lastPriceVerifiedAt:
            lastPriceVerifiedAt.trim() || new Date().toISOString().slice(0, 10),
          modelUrl: modelUrl.trim(),
          status,
          isFeatured,
          isTrending,
        },
        id,
      );
      if (
        replacedSavedImageRef.current &&
        replacedSavedImageRef.current !== persistedMainImageUrl
      ) {
        void deleteUploadedImage(replacedSavedImageRef.current);
        replacedSavedImageRef.current = null;
      }
      await refreshCatalog();
      navigate('/admin/products', {
        state: {
          savedProduct: {
            name: name.trim(),
            slug: finalSlug,
            status,
            isEditing,
          },
        },
      });
    } catch (err) {
      reportError(formatFirestoreErrorMessage(err, 'Failed to save product.'));
    } finally {
      setSaving(false);
    }
  };

  const discountPreview = calculateDiscountPercent(
    Number(currentPrice || 0),
    originalPrice ? Number(originalPrice) : undefined,
  );

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-display text-2xl font-semibold text-[#111111]">
              {isEditing ? 'Edit Product' : 'Create New Product'}
            </h1>
            <p className="text-sm text-[#5C5852]">
              Upload genuine product photography, configure multi-retailer affiliate links, and verify pricing timestamps.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#F3F0EA] border border-black/10 text-xs font-medium text-[#111111]"
          >
            <Eye className="w-4 h-4" />
            <span>Preview</span>
          </button>
        </div>

        {error && (
          <div
            ref={errorAlertRef}
            role="alert"
            className="flex items-start gap-2.5 p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="rounded-xl bg-white border border-black/10 p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-[#111111]">
              Product Information
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="p-name" className="block text-xs text-[#5C5852] mb-1.5">
                  Product Name *
                </label>
                <input
                  id="p-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (!isEditing) setSlug(slugify(e.target.value));
                  }}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111]"
                />
              </div>

              <div>
                <label htmlFor="p-slug" className="block text-xs text-[#5C5852] mb-1.5">
                  URL Slug
                </label>
                <input
                  id="p-slug"
                  type="text"
                  value={slug}
                  onChange={(e) => setSlug(slugify(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111] font-mono"
                />
              </div>
            </div>

            <div>
              <label htmlFor="p-desc" className="block text-xs text-[#5C5852] mb-1.5">
                Description
              </label>
              <textarea
                id="p-desc"
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="p-cat" className="block text-xs text-[#5C5852] mb-1.5">
                  Category *
                </label>
                {categories.length === 0 ? (
                  <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-800 space-y-1">
                    <p>No categories found in Firestore yet.</p>
                    <Link
                      to="/admin/categories"
                      className="inline-block font-semibold underline hover:text-amber-950"
                    >
                      Create a category first →
                    </Link>
                  </div>
                ) : (
                  <select
                    id="p-cat"
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111]"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label htmlFor="p-sub" className="block text-xs text-[#5C5852] mb-1.5">
                  Subcategory
                </label>
                <input
                  id="p-sub"
                  type="text"
                  value={subcategory}
                  onChange={(e) => setSubcategory(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111]"
                />
              </div>

              <div>
                <label htmlFor="p-brand" className="block text-xs text-[#5C5852] mb-1.5">
                  Brand
                </label>
                <input
                  id="p-brand"
                  type="text"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111]"
                />
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-white border border-black/10 p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-[#111111]">
                Pricing, Primary Affiliate Link &amp; Cross-Retailer Offers
              </h2>
              <div className="flex items-center gap-2">
                <label htmlFor="p-verified-at" className="text-xs text-[#5C5852]">
                  Price Verified:
                </label>
                <input
                  id="p-verified-at"
                  type="date"
                  value={lastPriceVerifiedAt}
                  onChange={(e) => setLastPriceVerifiedAt(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={() =>
                    setLastPriceVerifiedAt(new Date().toISOString().slice(0, 10))
                  }
                  className="px-2.5 py-1.5 rounded-lg bg-[#F3F0EA] border border-black/10 text-xs font-medium"
                >
                  Today
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-4">
              <div>
                <label htmlFor="p-platform" className="block text-xs text-[#5C5852] mb-1.5">
                  Primary Platform *
                </label>
                <select
                  id="p-platform"
                  value={platform}
                  onChange={(e) => setPlatform(e.target.value as ShoppingPlatform)}
                  className="w-full px-3 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111]"
                >
                  <option value="Amazon">Amazon</option>
                  <option value="Flipkart">Flipkart</option>
                  <option value="Meesho">Meesho</option>
                </select>
              </div>

              <div>
                <label htmlFor="p-price" className="block text-xs text-[#5C5852] mb-1.5">
                  Current Price (₹) *
                </label>
                <input
                  id="p-price"
                  type="number"
                  min={0}
                  required
                  value={currentPrice}
                  onChange={(e) => setCurrentPrice(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111] font-mono"
                />
              </div>

              <div>
                <label htmlFor="p-orig" className="block text-xs text-[#5C5852] mb-1.5">
                  Original Price (₹)
                </label>
                <input
                  id="p-orig"
                  type="number"
                  min={0}
                  value={originalPrice}
                  onChange={(e) => setOriginalPrice(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111] font-mono"
                />
              </div>

              <div>
                <label htmlFor="p-rating" className="block text-xs text-[#5C5852] mb-1.5">
                  Rating (0-5)
                </label>
                <input
                  id="p-rating"
                  type="number"
                  min={0}
                  max={5}
                  step={0.1}
                  value={rating}
                  onChange={(e) => setRating(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111] font-mono"
                />
              </div>

              <div>
                <p className="text-xs text-[#5C5852] mb-1.5">Calculated Discount</p>
                <div className="px-3 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm font-mono text-[#FF5532] tabular-nums">
                  {discountPreview}% off
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="p-aff" className="block text-xs text-[#5C5852] mb-1.5">
                Primary Affiliate URL *
              </label>
              <div className="flex flex-wrap gap-2">
                <input
                  id="p-aff"
                  type="url"
                  required
                  value={affiliateUrl}
                  onChange={(e) => setAffiliateUrl(e.target.value)}
                  placeholder="https://www.amazon.in/dp/..."
                  className="flex-1 min-w-[240px] px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111] font-mono"
                />
                <button
                  type="button"
                  onClick={handleAutoTagPrimary}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-[#111111] hover:bg-[#FF5532] text-xs font-semibold text-white transition-colors"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>Auto-Tag URL</span>
                </button>
              </div>
              {tagNotice && (
                <p className="text-xs font-mono text-[#5C5852] mt-1.5">{tagNotice}</p>
              )}
            </div>

            {/* Additional Cross-Retailer Offers */}
            <div className="pt-4 border-t border-black/10 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold text-[#111111]">
                    Additional Retailer Offers (Cross-Retailer Comparison)
                  </h3>
                  <p className="text-[11px] text-[#5C5852]">
                    Add links from other stores so visitors can compare retailers side-by-side on one product page.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setRetailerOffers((prev) => [
                      ...prev,
                      {
                        platform: platform === 'Amazon' ? 'Flipkart' : 'Amazon',
                        affiliateUrl: '',
                        currentPrice: Number(currentPrice) || 0,
                        originalPrice: originalPrice ? Number(originalPrice) : undefined,
                        note: '',
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F3F0EA] text-xs font-medium text-[#111111]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Store Offer</span>
                </button>
              </div>

              {retailerOffers.map((offer, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-lg bg-[#FAF8F5] border border-black/10 space-y-2.5"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                    <select
                      value={offer.platform}
                      onChange={(e) =>
                        setRetailerOffers((prev) =>
                          prev.map((row, i) =>
                            i === idx
                              ? { ...row, platform: e.target.value as ShoppingPlatform }
                              : row,
                          ),
                        )
                      }
                      aria-label={`Offer ${idx + 1} platform`}
                      className="px-3 py-2 rounded-lg bg-white border border-black/15 text-xs"
                    >
                      <option value="Amazon">Amazon</option>
                      <option value="Flipkart">Flipkart</option>
                      <option value="Meesho">Meesho</option>
                    </select>
                    <input
                      type="number"
                      min={0}
                      value={offer.currentPrice}
                      onChange={(e) =>
                        setRetailerOffers((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, currentPrice: Number(e.target.value) } : row,
                          ),
                        )
                      }
                      placeholder="Price (₹)"
                      aria-label={`Offer ${idx + 1} current price`}
                      className="px-3 py-2 rounded-lg bg-white border border-black/15 text-xs font-mono"
                    />
                    <input
                      type="number"
                      min={0}
                      value={offer.originalPrice ?? ''}
                      onChange={(e) =>
                        setRetailerOffers((prev) =>
                          prev.map((row, i) =>
                            i === idx
                              ? {
                                  ...row,
                                  originalPrice: e.target.value
                                    ? Number(e.target.value)
                                    : undefined,
                                }
                              : row,
                          ),
                        )
                      }
                      placeholder="MRP (₹)"
                      aria-label={`Offer ${idx + 1} MRP`}
                      className="px-3 py-2 rounded-lg bg-white border border-black/15 text-xs font-mono"
                    />
                    <input
                      type="text"
                      value={offer.note || ''}
                      onChange={(e) =>
                        setRetailerOffers((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, note: e.target.value } : row,
                          ),
                        )
                      }
                      placeholder="Note (e.g. Official seller)"
                      className="px-3 py-2 rounded-lg bg-white border border-black/15 text-xs"
                    />
                  </div>

                  <div className="flex flex-wrap gap-2 items-center">
                    <input
                      type="url"
                      value={offer.affiliateUrl}
                      onChange={(e) =>
                        setRetailerOffers((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, affiliateUrl: e.target.value } : row,
                          ),
                        )
                      }
                      placeholder="https://..."
                      className="flex-1 min-w-[220px] px-3 py-2 rounded-lg bg-white border border-black/15 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => handleAutoTagOffer(idx)}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#111111] text-white text-xs font-medium"
                    >
                      <Wand2 className="w-3 h-3" />
                      <span>Auto-Tag</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setRetailerOffers((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label={`Remove store offer ${idx + 1}`}
                      className="p-2 text-rose-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl bg-white border border-black/10 p-6 space-y-5">
            <h2 className="font-display text-base font-semibold text-[#111111]">
              Product Photography & Optional 3D Asset
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-3">
                <label className="block text-xs text-[#5C5852]">
                  Main Product Image (JPG, PNG, WEBP) *
                </label>
                <label
                  className={`flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-[#FAF8F5] border border-dashed text-xs font-medium text-[#111111] transition-colors ${
                    uploadingMain
                      ? 'border-[#FF5532] opacity-80 cursor-wait'
                      : mainUploadStatus === 'error'
                        ? 'border-rose-400 hover:border-rose-500 cursor-pointer'
                        : 'border-black/25 hover:border-[#FF5532] cursor-pointer'
                  }`}
                >
                  {uploadingMain ? (
                    <Loader2 className="w-4 h-4 text-[#FF5532] animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4 text-[#FF5532]" />
                  )}
                  <span>
                    {uploadingMain
                      ? `Uploading image (${mainUploadProgress}%)...`
                      : isValidPersistedImageUrl(mainImageUrl)
                        ? 'Replace Main Image'
                        : 'Upload Main Image'}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={uploadingMain}
                    onChange={handleMainImageSelect}
                    className="sr-only"
                  />
                </label>

                {uploadingMain && (
                  <div className="space-y-1.5" role="status" aria-live="polite">
                    <div className="h-1.5 w-full rounded-full bg-[#EDE9E0] overflow-hidden">
                      <div
                        className="h-full bg-[#FF5532] transition-all duration-200"
                        style={{ width: `${Math.max(5, mainUploadProgress)}%` }}
                      />
                    </div>
                    <p className="text-[11px] font-mono text-[#5C5852]">
                      Optimizing and uploading to ImageKit ({mainUploadProgress}%)...
                    </p>
                  </div>
                )}

                {mainUploadStatus === 'error' && mainUploadError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{mainUploadError}</span>
                  </div>
                )}

                {!uploadingMain && isValidPersistedImageUrl(mainImageUrl) && (
                  <div
                    role="status"
                    className="flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                    <span className="truncate">
                      {isEditing && initialSavedImageUrlRef.current === mainImageUrl
                        ? 'Saved main product image preserved'
                        : 'Image uploaded & ready to save'}
                    </span>
                  </div>
                )}

                {((uploadingMain && mainPreviewLocal) ||
                  isValidPersistedImageUrl(mainImageUrl)) && (
                  <div className="relative aspect-[4/3] w-52 rounded-lg overflow-hidden border border-black/10 bg-[#EDE9E0]">
                    <SafeImage
                      src={
                        uploadingMain && mainPreviewLocal
                          ? mainPreviewLocal
                          : mainImageUrl
                      }
                      alt="Main product preview"
                      className="w-full h-full object-cover"
                    />
                    {uploadingMain && (
                      <div className="absolute inset-0 bg-black/45 flex flex-col items-center justify-center gap-1.5 text-white">
                        <Loader2 className="w-5 h-5 animate-spin" />
                        <span className="text-[11px] font-mono font-semibold">
                          Uploading {mainUploadProgress}%
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <label className="block text-xs text-[#5C5852]">
                  Additional Gallery Images (Optional, {galleryImages.length} / {MAX_PRODUCT_GALLERY_IMAGES})
                </label>
                <label
                  className={`flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-[#FAF8F5] border border-dashed text-xs font-medium text-[#111111] transition-colors ${
                    uploadingGallery
                      ? 'border-[#FF5532] opacity-80 cursor-wait'
                      : galleryImages.length >= MAX_PRODUCT_GALLERY_IMAGES
                        ? 'border-black/15 opacity-60 cursor-not-allowed'
                        : 'border-black/25 hover:border-[#FF5532] cursor-pointer'
                  }`}
                >
                  {uploadingGallery ? (
                    <Loader2 className="w-4 h-4 text-[#FF5532] animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4 text-[#FF5532]" />
                  )}
                  <span>
                    {uploadingGallery
                      ? `Uploading gallery (${galleryUploadProgress}%)...`
                      : galleryImages.length >= MAX_PRODUCT_GALLERY_IMAGES
                        ? `Gallery limit reached (${MAX_PRODUCT_GALLERY_IMAGES})`
                        : 'Upload Gallery Images'}
                  </span>
                  <input
                    type="file"
                    multiple
                    disabled={uploadingGallery || galleryImages.length >= MAX_PRODUCT_GALLERY_IMAGES}
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleGalleryUpload}
                    className="sr-only"
                  />
                </label>

                {galleryError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{galleryError}</span>
                  </div>
                )}

                {galleryImages.length > 0 && (
                  <div className="flex flex-wrap gap-3">
                    {galleryImages.map((img, idx) => (
                      <div
                        key={`${img.url}-${idx}`}
                        className="relative w-24 h-20 rounded-lg overflow-hidden border border-black/10 bg-[#EDE9E0]"
                      >
                        <SafeImage
                          src={img.thumbnailUrl || img.url}
                          alt={`Gallery ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => void handleRemoveGalleryImage(idx)}
                          aria-label={`Remove gallery image ${idx + 1}`}
                          className="absolute top-1 right-1 p-1 rounded bg-white/90 text-rose-600"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="p-glb" className="block text-xs text-[#5C5852] mb-1.5">
                Optional Genuine 3D Model URL (.glb / .gltf)
              </label>
              <input
                id="p-glb"
                type="url"
                value={modelUrl}
                onChange={(e) => setModelUrl(e.target.value)}
                placeholder="https://cdn.example.com/models/item.glb"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111] font-mono"
              />
            </div>
          </div>

          <div className="rounded-xl bg-white border border-black/10 p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#111111]">
                Specifications & Variants
              </h2>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setSpecifications((prev) => [...prev, { label: '', value: '' }])
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F3F0EA] text-xs font-medium text-[#111111]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Spec</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setVariants((prev) => [...prev, { name: '', options: [] }])
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F3F0EA] text-xs font-medium text-[#111111]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Variant</span>
                </button>
              </div>
            </div>

            {specifications.map((spec, idx) => (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-11 gap-2 items-center">
                <input
                  type="text"
                  placeholder="Specification (e.g. Battery)"
                  value={spec.label}
                  onChange={(e) => {
                    const next = [...specifications];
                    next[idx] = { ...spec, label: e.target.value };
                    setSpecifications(next);
                  }}
                  className="sm:col-span-5 px-3 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-xs text-[#111111]"
                />
                <input
                  type="text"
                  placeholder="Value (e.g. 40 Hours)"
                  value={spec.value}
                  onChange={(e) => {
                    const next = [...specifications];
                    next[idx] = { ...spec, value: e.target.value };
                    setSpecifications(next);
                  }}
                  className="sm:col-span-5 px-3 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-xs text-[#111111]"
                />
                <button
                  type="button"
                  onClick={() =>
                    setSpecifications((prev) => prev.filter((_, i) => i !== idx))
                  }
                  aria-label="Remove specification"
                  className="sm:col-span-1 p-2 text-rose-600"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}

            {variants.map((v, idx) => (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-11 gap-2 items-center">
                <input
                  type="text"
                  placeholder="Variant Name (e.g. Size)"
                  value={v.name}
                  onChange={(e) => {
                    const next = [...variants];
                    next[idx] = { ...v, name: e.target.value };
                    setVariants(next);
                  }}
                  className="sm:col-span-4 px-3 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-xs text-[#111111]"
                />
                <input
                  type="text"
                  placeholder="Options comma-separated (e.g. S, M, L)"
                  value={v.options.join(', ')}
                  onChange={(e) => {
                    const next = [...variants];
                    next[idx] = {
                      ...v,
                      options: e.target.value
                        .split(',')
                        .map((o) => o.trim())
                        .filter(Boolean),
                    };
                    setVariants(next);
                  }}
                  className="sm:col-span-6 px-3 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-xs text-[#111111]"
                />
                <button
                  type="button"
                  onClick={() =>
                    setVariants((prev) => prev.filter((_, i) => i !== idx))
                  }
                  aria-label="Remove variant"
                  className="sm:col-span-1 p-2 text-rose-600"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="rounded-xl bg-white border border-black/10 p-6 space-y-4">
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-6 text-sm text-[#111111]">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={status === 'published'}
                    onChange={(e) =>
                      setStatus(e.target.checked ? 'published' : 'draft')
                    }
                  />
                  <span>Publish immediately</span>
                </label>

                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isFeatured}
                    onChange={(e) => setIsFeatured(e.target.checked)}
                  />
                  <span>Featured</span>
                </label>

                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isTrending}
                    onChange={(e) => setIsTrending(e.target.checked)}
                  />
                  <span>Trending</span>
                </label>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => navigate('/admin/products')}
                  className="px-4 py-2.5 rounded-lg bg-[#F3F0EA] text-xs font-medium text-[#111111]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loadingProduct || saving || uploadingMain || uploadingGallery}
                  className="px-6 py-2.5 rounded-lg bg-[#FF5532] hover:bg-[#E24322] text-xs font-semibold text-white disabled:opacity-50 transition-colors"
                >
                  {loadingProduct
                    ? 'Loading...'
                    : saving
                      ? 'Saving...'
                      : uploadingMain || uploadingGallery
                        ? 'Uploading image...'
                        : isEditing
                          ? 'Save Changes'
                          : 'Save Product'}
                </button>
              </div>
            </div>
          </div>
        </form>

        {previewOpen && (
          <div
            className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Product Preview"
          >
            <div className="max-w-lg w-full rounded-xl bg-white border border-black/10 p-6 space-y-4">
              <div className="aspect-[4/3] rounded-lg overflow-hidden bg-[#EDE9E0]">
                <SafeImage
                  src={mainImageUrl || mainPreviewLocal}
                  alt={name || 'Product preview'}
                  className="w-full h-full object-cover"
                />
              </div>
              <p className="text-xs text-[#FF5532] font-medium">
                {platform} · {status}
              </p>
              <h3 className="font-display text-xl font-semibold text-[#111111]">
                {name || 'Untitled Product'}
              </h3>
              <p className="text-lg font-mono text-[#111111]">₹{currentPrice || 0}</p>
              <p className="text-sm text-[#5C5852] line-clamp-3">{description}</p>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="w-full py-2.5 rounded-lg bg-[#111111] text-xs font-semibold text-white"
              >
                Close Preview
              </button>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
