import { deleteObject, getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { auth, storage } from '../integrations/firebase';
import {
  inferImageMimeType,
  isValidPersistedImageUrl,
  validateImageUploadFile,
} from '../utils/catalog';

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

function mimeToExtension(mimeType: string): string {
  const normalized = mimeType.trim().toLowerCase();
  if (normalized === 'image/webp') return '.webp';
  if (normalized === 'image/png') return '.png';
  return '.jpg';
}

async function resizeImageToBlob(
  file: File,
  maxDimension: number,
  quality: number,
): Promise<{ blob: Blob; mimeType: string; ext: string }> {
  const fallbackMime = inferImageMimeType(file) || 'image/jpeg';
  const fallbackExt = mimeToExtension(fallbackMime);

  try {
    const bitmap = await createImageBitmap(file);
    try {
      const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
      const targetWidth = Math.max(1, Math.round(bitmap.width * scale));
      const targetHeight = Math.max(1, Math.round(bitmap.height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        return { blob: file, mimeType: fallbackMime, ext: fallbackExt };
      }
      ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);

      const preferWebp = fallbackMime === 'image/webp' || fallbackMime === 'image/png';
      const targetMime = preferWebp ? 'image/webp' : 'image/jpeg';

      const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob((result) => resolve(result), targetMime, quality);
      });

      if (!blob || blob.size === 0) {
        return { blob: file, mimeType: fallbackMime, ext: fallbackExt };
      }

      const actualMime = (blob.type || targetMime).toLowerCase();
      return {
        blob,
        mimeType: actualMime,
        ext: mimeToExtension(actualMime),
      };
    } finally {
      bitmap.close();
    }
  } catch {
    return {
      blob: file,
      mimeType: fallbackMime,
      ext: fallbackExt,
    };
  }
}

let cachedFirebaseStorageReady: boolean | null = null;

async function isFirebaseStorageReady(): Promise<boolean> {
  if (cachedFirebaseStorageReady !== null) {
    return cachedFirebaseStorageReady;
  }
  try {
    const res = await fetch('/api/storage-status', {
      signal: AbortSignal.timeout(2000),
    });
    if (!res.ok) {
      cachedFirebaseStorageReady = false;
      return false;
    }
    const payload = (await res.json()) as { firebaseStorageReady?: boolean };
    cachedFirebaseStorageReady = Boolean(payload.firebaseStorageReady);
    return cachedFirebaseStorageReady;
  } catch {
    cachedFirebaseStorageReady = false;
    return false;
  }
}

function uploadViaExpressServer(
  folder: MediaFolder,
  baseName: string,
  optimized: { blob: Blob; mimeType: string; ext: string },
  thumbnail: { blob: Blob; mimeType: string; ext: string },
  idToken: string,
  onProgress?: (percent: number) => void,
): Promise<UploadedImageResult> {
  return new Promise((resolve, reject) => {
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

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/upload');
    xhr.setRequestHeader('Authorization', `Bearer ${idToken}`);
    xhr.timeout = 45000;

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        const pct = Math.min(95, Math.max(20, Math.round(20 + (evt.loaded / evt.total) * 75)));
        onProgress?.(pct);
      }
    };

    xhr.onload = () => {
      let payload: { url?: string; thumbnailUrl?: string; error?: string } = {};
      try {
        payload = JSON.parse(xhr.responseText || '{}') as {
          url?: string;
          thumbnailUrl?: string;
          error?: string;
        };
      } catch {
        payload = {};
      }

      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new Error(payload.error || `Upload failed with HTTP ${xhr.status}.`));
        return;
      }

      if (!isValidPersistedImageUrl(payload.url)) {
        reject(new Error('Upload succeeded but server did not return a valid persisted image URL.'));
        return;
      }

      const persistedUrl = payload.url!.trim();
      const persistedThumb = isValidPersistedImageUrl(payload.thumbnailUrl)
        ? payload.thumbnailUrl!.trim()
        : persistedUrl;

      onProgress?.(100);
      resolve({
        url: persistedUrl,
        thumbnailUrl: persistedThumb,
        provider: 'server-storage',
      });
    };

    xhr.onerror = () => {
      reject(new Error('Network error while uploading image to media storage.'));
    };

    xhr.ontimeout = () => {
      reject(new Error('Image upload timed out. Please try again.'));
    };

    xhr.send(formData);
  });
}

export async function uploadProductImage(
  file: File,
  folder: MediaFolder = 'products',
  onProgress?: (percent: number) => void,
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

  onProgress?.(5);
  const [optimized, thumbnail] = await Promise.all([
    resizeImageToBlob(file, 1600, 0.88),
    resizeImageToBlob(file, 480, 0.8),
  ]);
  onProgress?.(15);

  const idToken = await currentUser.getIdToken();
  const baseName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  if (await isFirebaseStorageReady()) {
    try {
      storage.maxUploadRetryTime = 8000;
      storage.maxOperationRetryTime = 8000;
      const mainRef = ref(storage, `${folder}/${baseName}${optimized.ext}`);
      const thumbRef = ref(storage, `${folder}/${baseName}-thumb${thumbnail.ext}`);

      await new Promise<void>((resolve, reject) => {
        const task = uploadBytesResumable(mainRef, optimized.blob, {
          contentType: optimized.mimeType,
        });
        task.on(
          'state_changed',
          (snap) => {
            if (snap.totalBytes > 0) {
              const pct = Math.min(
                90,
                Math.max(20, Math.round(20 + (snap.bytesTransferred / snap.totalBytes) * 70)),
              );
              onProgress?.(pct);
            }
          },
          (err) => reject(err),
          () => resolve(),
        );
      });

      await new Promise<void>((resolve, reject) => {
        const thumbTask = uploadBytesResumable(thumbRef, thumbnail.blob, {
          contentType: thumbnail.mimeType,
        });
        thumbTask.on('state_changed', undefined, (err) => reject(err), () => resolve());
      });

      const [url, thumbnailUrl] = await Promise.all([
        getDownloadURL(mainRef),
        getDownloadURL(thumbRef),
      ]);

      if (!isValidPersistedImageUrl(url)) {
        throw new Error('Firebase Storage did not return a valid download URL.');
      }

      onProgress?.(100);
      return {
        url,
        thumbnailUrl: isValidPersistedImageUrl(thumbnailUrl) ? thumbnailUrl : url,
        provider: 'firebase-storage',
      };
    } catch {
      cachedFirebaseStorageReady = false;
    }
  }

  return uploadViaExpressServer(folder, baseName, optimized, thumbnail, idToken, onProgress);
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
