import { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';
import {
  buildImageKitSrcSet,
  buildOptimizedImageKitUrl,
  isImageKitUrl,
} from '../../utils/imagekit';

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
  eager?: boolean;
  preferredWidth?: number;
  sizes?: string;
}

export function SafeImage({
  src,
  alt,
  className = '',
  fallbackTitle,
  eager = false,
  preferredWidth = 960,
  sizes,
}: SafeImageProps) {
  const [useRawFallback, setUseRawFallback] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setUseRawFallback(false);
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center bg-[#EDE9E0] text-[#5C5852] p-6 text-center ${className}`}
      >
        <ImageOff className="w-6 h-6 text-[#8C877E] mb-2" strokeWidth={1.5} />
        <span className="text-xs font-medium text-[#3B3834] line-clamp-2 max-w-[18ch]">
          {fallbackTitle || alt}
        </span>
      </div>
    );
  }

  const imageKitOptimized = !useRawFallback && isImageKitUrl(src);
  const resolvedSrc = imageKitOptimized
    ? buildOptimizedImageKitUrl(src, { width: preferredWidth, quality: 84 })
    : src;
  const srcSet = imageKitOptimized ? buildImageKitSrcSet(src) : undefined;

  return (
    <img
      src={resolvedSrc}
      srcSet={srcSet}
      sizes={srcSet ? sizes || '(max-width: 768px) 92vw, 50vw' : undefined}
      alt={alt}
      referrerPolicy="no-referrer"
      loading={eager ? 'eager' : 'lazy'}
      onError={() => {
        if (imageKitOptimized) {
          setUseRawFallback(true);
        } else {
          setFailed(true);
        }
      }}
      className={className}
    />
  );
}
