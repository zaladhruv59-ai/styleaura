import { useRef, useState } from 'react';
import { SafeImage } from '../ui/SafeImage';

interface ProductPerspectiveStageProps {
  images: Array<{ url: string; alt?: string }>;
  title: string;
  subtitle?: string;
  aspectClass?: string;
  darkSurface?: boolean;
}

export function ProductPerspectiveStage({
  images,
  title,
  subtitle,
  aspectClass = 'aspect-[4/3]',
  darkSurface = false,
}: ProductPerspectiveStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [tilt, setTilt] = useState({ rotateX: 0, rotateY: 0, shiftX: 0, shiftY: 0 });

  const safeImages =
    images.length > 0 ? images : [{ url: '', alt: title }];
  const current = safeImages[Math.min(activeIndex, safeImages.length - 1)];

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rotateX: Number((-ny * 8).toFixed(2)),
      rotateY: Number((nx * 10).toFixed(2)),
      shiftX: Number((-nx * 12).toFixed(2)),
      shiftY: Number((-ny * 12).toFixed(2)),
    });
  };

  const handleMouseLeave = () => {
    setTilt({ rotateX: 0, rotateY: 0, shiftX: 0, shiftY: 0 });
  };

  return (
    <div className="space-y-3">
      <div
        ref={containerRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        className="perspective-1200 relative group"
      >
        <div
          className={`relative overflow-hidden rounded-xl transition-transform duration-200 ease-out preserve-3d ${aspectClass} ${
            darkSurface
              ? 'bg-[#1A1A1A] border border-white/10 shadow-[0_28px_60px_rgba(0,0,0,0.45)]'
              : 'bg-[#EDE9E0] border border-black/10 shadow-[0_24px_48px_rgba(17,17,17,0.08)]'
          }`}
          style={{
            transform: `rotateX(${tilt.rotateX}deg) rotateY(${tilt.rotateY}deg)`,
          }}
        >
          <div
            className="w-full h-full transition-transform duration-200 ease-out"
            style={{
              transform: `scale(1.03) translate3d(${tilt.shiftX}px, ${tilt.shiftY}px, 0)`,
            }}
          >
            <SafeImage
              src={current.url}
              alt={current.alt || title}
              fallbackTitle={title}
              eager
              className="w-full h-full object-cover"
            />
          </div>

          {subtitle && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black/75 via-black/30 to-transparent">
              <p className="text-xs font-medium text-white/90">{subtitle}</p>
            </div>
          )}
        </div>
      </div>

      {safeImages.length > 1 && (
        <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
          {safeImages.map((img, idx) => (
            <button
              key={`${img.url}-${idx}`}
              type="button"
              onClick={() => setActiveIndex(idx)}
              aria-label={`View photo ${idx + 1} of ${title}`}
              className={`w-16 h-12 rounded-lg overflow-hidden shrink-0 border-2 transition-all ${
                idx === activeIndex
                  ? 'border-[#FF5532]'
                  : darkSurface
                    ? 'border-white/15 opacity-70 hover:opacity-100'
                    : 'border-black/10 opacity-75 hover:opacity-100'
              }`}
            >
              <SafeImage
                src={img.url}
                alt={img.alt || `${title} angle ${idx + 1}`}
                className="w-full h-full object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
