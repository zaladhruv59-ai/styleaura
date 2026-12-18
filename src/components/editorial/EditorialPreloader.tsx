import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

interface EditorialPreloaderProps {
  onComplete: () => void;
}

export function EditorialPreloader({ onComplete }: EditorialPreloaderProps) {
  const [progress, setProgress] = useState(0);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (params.get('autostart') === '1' || reduced) {
      setDone(true);
      onComplete();
      return;
    }

    const start = performance.now();
    const duration = 700;
    let raf = 0;

    const step = (now: number) => {
      const pct = Math.min(100, Math.round(((now - start) / duration) * 100));
      setProgress(pct);
      if (pct < 100) {
        raf = requestAnimationFrame(step);
      } else {
        setTimeout(() => {
          setDone(true);
          onComplete();
        }, 140);
      }
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [onComplete]);

  return (
    <AnimatePresence>
      {!done && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ y: '-100%', transition: { duration: 0.55, ease: [0.16, 1, 0.3, 1] } }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#111111] text-[#FAF8F5]"
          aria-label="Loading StyleAura editorial discovery"
        >
          <p className="text-xs tracking-[0.22em] text-[#FF5532] font-medium mb-3">
            CURATED DISCOVERY · EDITION 2026
          </p>
          <h2 className="font-display text-4xl sm:text-5xl font-semibold tracking-[0.14em] mb-6">
            StyleAura
          </h2>
          <div className="w-56 h-[2px] bg-white/15 overflow-hidden">
            <div
              className="h-full bg-[#FF5532] transition-all duration-75"
              style={{ width: `${progress}%` }}
            />
          </div>
          <span className="mt-3 text-xs font-mono text-white/60 tabular-nums">
            {progress}%
          </span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
