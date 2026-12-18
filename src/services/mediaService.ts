import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { auth, storage } from '../integrations/firebase';
import { validateImageUploadFile } from '../utils/catalog';

export type MediaFolder =
  | 'products'
  | 'product-gallery'
  | 'banners'
  | 'categories'
  | 'collections';

export interface UploadedImageResult {
  url: string;
  thumbnailUrl: string;
  provider: 'firebase-storage' | 'server-storage';
}

async function resizeImageToBlob(
  file: File,
  maxDimension: number,
  quality: number,
): Promise<{ blob: Blob; mimeType: string; ext: string }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
  const targetWidth = Math.max(1, Math.round(bitmap.width * scale));
  const targetHeight = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    return {
      blob: file,
      mimeType: file.type || 'image/jpeg',
      ext: file.type === 'image/png' ? '.png' : '.jpg',
    };
  }
  ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
  bitmap.close();

  const preferWebp = file.type === 'image/webp' || file.type === 'image/png';
  const targetMime = preferWebp ? 'image/webp' : 'image/jpeg';
  const ext = preferWebp ? '.webp' : '.jpg';

  const blob = await new Promise<Blob>((resolve) => {
    canvas.toBlob(
      (result) => {
        if (result) resolve(result);
        else resolve(file);
      },
      targetMime,
      quality,
    );
  });

  return { blob, mimeType: targetMime, ext };
}

export async function uploadProductImage(
  file: File,
  folder: MediaFolder = 'products',
): Promise<UploadedImageResult> {
  const check = validateImageUploadFile(file);
  if (!check.valid) {
    throw new Error(check.error ?? 'Invalid image file.');
  }

  await auth.authStateReady();
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Admin sign-in is required to upload images.');
  }

  const [optimized, thumbnail] = await Promise.all([
    resizeImageToBlob(file, 1600, 0.88),
    resizeImageToBlob(file, 480, 0.8),
  ]);

  const idToken = await currentUser.getIdToken();
  const baseName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  // Attempt Firebase Storage first when configured & rules allow, else persist via Express server storage
  try {
    const mainRef = ref(storage, `${folder}/${baseName}${optimized.ext}`);
    const thumbRef = ref(storage, `${folder}/${baseName}-thumb${thumbnail.ext}`);
    await uploadBytes(mainRef, optimized.blob, { contentType: optimized.mimeType });
    await uploadBytes(thumbRef, thumbnail.blob, { contentType: thumbnail.mimeType });
    const [url, thumbnailUrl] = await Promise.all([
      getDownloadURL(mainRef),
      getDownloadURL(thumbRef),
    ]);
    return { url, thumbnailUrl, provider: 'firebase-storage' };
  } catch {
    // Fallback to authenticated Express persistent media storage
    const formData = new FormData();
    formData.append('folder', folder);
    formData.append(
      'file',
      new File([optimized.blob], `${baseName}${optimized.ext}`, {
        type: optimized.mimeType,
      }),
    );
    formData.append(
      'thumbnail',
      new File([thumbnail.blob], `${baseName}-thumb${thumbnail.ext}`, {
        type: thumbnail.mimeType,
      }),
    );

    const response = await fetch('/api/upload', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
      body: formData,
    });

    if (!response.ok) {
      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
      };
      throw new Error(payload.error || 'Failed to upload image.');
    }

    const data = (await response.json()) as {
      url: string;
      thumbnailUrl: string;
    };

    return {
      url: data.url,
      thumbnailUrl: data.thumbnailUrl,
      provider: 'server-storage',
    };
  }
}

export async function deleteUploadedImage(url: string): Promise<void> {
  if (!url) return;
  await auth.authStateReady();
  const currentUser = auth.currentUser;
  if (!currentUser) return;

  if (url.includes('firebasestorage.googleapis.com')) {
    try {
      const fileRef = ref(storage, url);
      await deleteObject(fileRef);
    } catch {
      // Ignore if object already removed
    }
    return;
  }

  if (url.startsWith('/uploads/')) {
    const idToken = await currentUser.getIdToken();
    await fetch('/api/upload', {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ url }),
    }).catch(() => undefined);
  }
}
