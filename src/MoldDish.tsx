import React, { useEffect, useRef } from 'react';
import { drawMoldPatchPreview } from './drawMoldAndBacteria';
import { resetMoldPreviews } from './moldPreview';
import type { MoldId } from './rules';

export const MoldPatchCanvas: React.FC<{
  mold: MoldId;
  className?: string;
  isSelected: boolean;
  reduceEffects?: boolean;
}> = ({
  mold,
  isSelected,
  reduceEffects = false,
  className = 'h-14 w-full rounded-lg border border-white/10',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const shouldAnimate = isSelected && !reduceEffects && !prefersReducedMotion;

    let rafId = 0;
    let timerId = 0;
    let isDestroyed = false;
    let width = 88;
    let height = 56;
    let dpr = 1;

    const cancelScheduled = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (timerId) {
        window.clearTimeout(timerId);
        timerId = 0;
      }
    };

    const drawFrame = (now: number) => {
      rafId = 0;
      if (isDestroyed) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      drawMoldPatchPreview(ctx, mold, width, height, now, !shouldAnimate);

      if (shouldAnimate && !document.hidden) {
        // Animate only the selected mold preview, capped at 20 fps (~50 ms)
        timerId = window.setTimeout(() => {
          timerId = 0;
          if (!isDestroyed && !document.hidden && !rafId) {
            rafId = requestAnimationFrame(drawFrame);
          }
        }, 50);
      }
    };

    const scheduleNow = () => {
      if (isDestroyed) return;
      cancelScheduled();
      rafId = requestAnimationFrame(drawFrame);
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(48, Math.round(rect.width));
      height = Math.max(40, Math.round(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      scheduleNow();
    };

    const handleVisibility = () => {
      if (document.hidden) {
        cancelScheduled();
      } else if (shouldAnimate) {
        scheduleNow();
      }
    };

    const handleRestored = () => {
      resetMoldPreviews();
      scheduleNow();
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    canvas.addEventListener('contextrestored', handleRestored);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      isDestroyed = true;
      cancelScheduled();
      ro.disconnect();
      canvas.removeEventListener('contextrestored', handleRestored);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [mold, isSelected, reduceEffects]);

  return (
    <canvas
      ref={canvasRef}
      className={className}
      aria-hidden="true"
    />
  );
};

/** A living colony under glass. */
export const MoldDish: React.FC<{
  mold: MoldId;
  live: boolean;
  reduceEffects?: boolean;
  style?: React.CSSProperties;
  className?: string;
}> = ({ mold, live, reduceEffects, style, className = '' }) => (
  <span className={`dish block ${className}`} style={style} aria-hidden="true">
    <MoldPatchCanvas
      mold={mold}
      isSelected={live}
      reduceEffects={reduceEffects}
      className="block h-full w-full rounded-full"
    />
  </span>
);
