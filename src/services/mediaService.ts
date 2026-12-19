import { auth } from '../integrations/firebase';
import {
  inferImageMimeType,
  isValidPersistedImageUrl,
  validateImageUploadFile,
} from '../utils/catalog';
import {
  buildOptimizedImageKitUrl,
  isImageKitUrl,
  mapImageKitHttpError,
} from '../utils/imagekit';

export type MediaFolder =
  | 'products'
  | 'product-gallery'
  | 'banners'
  | 'categories'
  | 'collections';

export interface UploadedImageResult {
  url: string;
  thumbnailUrl: string;
  fileId?: string;
  provider: 'imagekit';
}

interface ImageKitAuthResponse {
  token?: string;
  expire?: number;
  signature?: string;
  publicKey?: string;
  urlEndpoint?: string;
  error?: string;
}

const IMAGEKIT_UPLOAD_ENDPOINT = 'https://upload.imagekit.io/api/v1/files/upload';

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

async function fetchImageKitUploadAuth(idToken: string): Promise<{
  token: string;
  expire: number;
  signature: string;
  publicKey: string;
  urlEndpoint: string;
}> {
  let response: Response;
  try {
    response = await fetch('/api/imagekit-auth', {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
      signal: AbortSignal.timeout(10_000),
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'TimeoutError') {
      throw new Error('Timed out contacting /api/imagekit-auth. Please try again.');
    }
    throw new Error('Network error contacting /api/imagekit-auth.');
  }

  let payload: ImageKitAuthResponse = {};
  let rawText = '';
  try {
    rawText = await response.text();
    if (rawText) {
      payload = JSON.parse(rawText) as ImageKitAuthResponse;
    }
  } catch {
    payload = {};
  }

  if (!response.ok) {
    if (response.status === 404) {
      throw new Error(
        'Upload authentication failed with HTTP 404: /api/imagekit-auth was not found on this deployment.',
      );
    }
    if (response.status === 401 || response.status === 403) {
      throw new Error(
        payload.error || 'Admin authentication is required to upload images to ImageKit.',
      );
    }
    const plainFallback =
      !payload.error && rawText && !rawText.trim().startsWith('<')
        ? ` (${rawText.trim().slice(0, 140)})`
        : '';
    throw new Error(
      payload.error ||
        `Failed to obtain ImageKit upload signature (HTTP ${response.status})${plainFallback}.`,
    );
  }

  if (
    !payload.token ||
    !payload.signature ||
    !payload.publicKey ||
    !payload.urlEndpoint ||
    typeof payload.expire !== 'number'
  ) {
    throw new Error('Server returned incomplete ImageKit authentication parameters.');
  }

  return {
    token: payload.token,
    expire: payload.expire,
    signature: payload.signature,
    publicKey: payload.publicKey,
    urlEndpoint: payload.urlEndpoint,
  };
}

function uploadDirectToImageKit(
  folder: MediaFolder,
  baseName: string,
  optimized: { blob: Blob; mimeType: string; ext: string },
  authParams: {
    token: string;
    expire: number;
    signature: string;
    publicKey: string;
  },
  onProgress?: (percent: number) => void,
): Promise<UploadedImageResult> {
  return new Promise((resolve, reject) => {
    const fileName = `${baseName}${optimized.ext}`;
    const formData = new FormData();
    formData.append(
      'file',
      new File([optimized.blob], fileName, {
        type: optimized.mimeType,
      }),
    );
    formData.append('fileName', fileName);
    formData.append('publicKey', authParams.publicKey);
    formData.append('signature', authParams.signature);
    formData.append('expire', String(authParams.expire));
    formData.append('token', authParams.token);
    formData.append('folder', `/styleaura/${folder}`);
    formData.append('useUniqueFileName', 'true');

    const xhr = new XMLHttpRequest();
    xhr.open('POST', IMAGEKIT_UPLOAD_ENDPOINT);
    xhr.timeout = 45_000;

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        const pct = Math.min(95, Math.max(25, Math.round(25 + (evt.loaded / evt.total) * 70)));
        onProgress?.(pct);
      }
    };

    xhr.onload = () => {
      let payload: {
        url?: string;
        fileId?: string;
        thumbnailUrl?: string;
        message?: string;
      } = {};
      try {
        payload = JSON.parse(xhr.responseText || '{}') as {
          url?: string;
          fileId?: string;
          thumbnailUrl?: string;
          message?: string;
        };
      } catch {
        payload = {};
      }

      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new Error(mapImageKitHttpError(xhr.status, payload.message)));
        return;
      }

      if (!isValidPersistedImageUrl(payload.url)) {
        reject(
          new Error('ImageKit upload completed without a valid persistent image URL.'),
        );
        return;
      }

      const persistedUrl = payload.url.trim();
      const optimizedThumb = buildOptimizedImageKitUrl(persistedUrl, {
        width: 480,
        quality: 80,
      });

      onProgress?.(100);
      resolve({
        url: persistedUrl,
        thumbnailUrl: isValidPersistedImageUrl(optimizedThumb)
          ? optimizedThumb
          : persistedUrl,
        fileId: payload.fileId,
        provider: 'imagekit',
      });
    };

    xhr.onerror = () => {
      reject(new Error(mapImageKitHttpError(0)));
    };

    xhr.ontimeout = () => {
      reject(new Error('ImageKit upload timed out after 45 seconds. Please try again.'));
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
  const [optimized, idToken] = await Promise.all([
    resizeImageToBlob(file, 1600, 0.88),
    currentUser.getIdToken(),
  ]);
  onProgress?.(15);

  const authParams = await fetchImageKitUploadAuth(idToken);
  onProgress?.(22);

  const baseName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return uploadDirectToImageKit(folder, baseName, optimized, authParams, onProgress);
}

export async function deleteUploadedImage(url: string): Promise<void> {
  if (!url || !isImageKitUrl(url)) return;

  await auth.authStateReady();
  const currentUser = auth.currentUser;
  if (!currentUser) return;

  try {
    const idToken = await currentUser.getIdToken();
    await fetch('/api/imagekit-delete', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ url }),
    });
  } catch {
    // Non-blocking cleanup for replaced/removed media
  }
}
