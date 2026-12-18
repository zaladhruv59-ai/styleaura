export interface ImageKitTransformOptions {
  width?: number;
  height?: number;
  quality?: number;
  crop?: 'at_max' | 'maintain_ratio' | 'force';
}

export function isImageKitUrl(rawUrl: string | undefined): boolean {
  if (!rawUrl) return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith('/')) return false;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    return (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      (host === 'ik.imagekit.io' || host.endsWith('.imagekit.io'))
    );
  } catch {
    return false;
  }
}

export function buildOptimizedImageKitUrl(
  rawUrl: string,
  options: ImageKitTransformOptions = {},
): string {
  if (!isImageKitUrl(rawUrl)) {
    return rawUrl;
  }

  try {
    const parsed = new URL(rawUrl.trim());
    const transforms: string[] = [];

    if (typeof options.width === 'number' && options.width > 0) {
      transforms.push(`w-${Math.round(options.width)}`);
    }
    if (typeof options.height === 'number' && options.height > 0) {
      transforms.push(`h-${Math.round(options.height)}`);
    }
    if ((options.width || options.height) && options.crop) {
      transforms.push(`c-${options.crop}`);
    } else if (options.width && options.height) {
      transforms.push('c-at_max');
    }

    transforms.push('f-auto');
    if (typeof options.quality === 'number' && options.quality >= 10 && options.quality <= 100) {
      transforms.push(`q-${Math.round(options.quality)}`);
    } else {
      transforms.push('q-auto');
    }

    parsed.searchParams.set('tr', transforms.join(','));
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

export function buildImageKitSrcSet(
  rawUrl: string | undefined,
  widths: number[] = [400, 800, 1200, 1600],
  quality = 82,
): string | undefined {
  if (!rawUrl || !isImageKitUrl(rawUrl)) {
    return undefined;
  }
  const uniqueWidths = Array.from(
    new Set(widths.filter((w) => Number.isFinite(w) && w > 0).map((w) => Math.round(w))),
  ).sort((a, b) => a - b);

  if (uniqueWidths.length === 0) return undefined;

  return uniqueWidths
    .map(
      (width) =>
        `${buildOptimizedImageKitUrl(rawUrl, { width, quality })} ${width}w`,
    )
    .join(', ');
}

export function mapImageKitHttpError(status: number, serverMessage?: string): string {
  const detail = serverMessage?.trim();

  if (status === 0) {
    return 'Network error while uploading image to ImageKit. Check your internet connection and try again.';
  }
  if (status === 400) {
    return detail
      ? `ImageKit rejected the image (${detail}).`
      : 'ImageKit rejected the upload request. Ensure the file is a valid JPG, PNG, or WEBP image.';
  }
  if (status === 401 || status === 403) {
    return detail
      ? `ImageKit upload authentication failed (${detail}). Verify IMAGEKIT_PUBLIC_KEY and IMAGEKIT_PRIVATE_KEY on the server.`
      : 'ImageKit upload authentication failed (HTTP 401/403). Verify server ImageKit credentials and try again.';
  }
  if (status === 404) {
    return 'Upload endpoint returned HTTP 404. Ensure /api/imagekit-auth is deployed and IMAGEKIT_URL_ENDPOINT is valid.';
  }
  if (status === 413) {
    return 'Image file exceeds the maximum upload size limit. Please upload an image under 8 MB.';
  }
  if (status === 429) {
    return 'ImageKit rate or monthly plan limit reached (HTTP 429). Please wait a moment or check your ImageKit account quota.';
  }
  if (status >= 500) {
    return detail
      ? `ImageKit service error (${detail}). Please try again shortly.`
      : `ImageKit upload failed with HTTP ${status}. Please try again shortly.`;
  }

  return detail || `ImageKit upload failed with HTTP ${status}.`;
}
