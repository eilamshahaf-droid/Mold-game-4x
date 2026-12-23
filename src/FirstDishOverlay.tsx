import React, { useEffect, useState } from 'react';
import { FIRST_DISH_CHAPTERS, type DishStep } from './firstDish';
import type { MoldDefinition } from './rules';
import { RichText } from './icons';

interface FirstDishOverlayProps {
  step: DishStep;
  counter: string | null;
  moldDef: MoldDefinition;
  /** Bumped on every wrong tap: shakes the goal card. */
  shakeToken: number;
  headerRef: React.RefObject<HTMLElement | null>;
  /** The button the current goal points at, if any. */
  targetRef: React.RefObject<HTMLElement | null> | null;
  /** One more line, only while it matters. */
  note?: string | null;
  onSkip: () => void;
}

/** One goal at a time: a petri-dish progress row, one line, and a pulse on the button that matters. */
export const FirstDishOverlay: React.FC<FirstDishOverlayProps> = ({
  step,
  counter,
  moldDef,
  shakeToken,
  headerRef,
  targetRef,
  note = null,
  onSkip,
}) => {
  const [top, setTop] = useState<number>(104);
  const [ring, setRing] = useState<DOMRect | null>(null);
  const [shaking, setShaking] = useState<boolean>(false);

  useEffect(() => {
    if (shakeToken === 0) return;
    setShaking(true);
    const tid = window.setTimeout(() => setShaking(false), 380);
    return () => window.clearTimeout(tid);
  }, [shakeToken]);

  useEffect(() => {
    const measure = () => {
      const bottom = headerRef.current?.getBoundingClientRect().bottom ?? 96;
      setTop(Math.round(bottom + 8));
      const rect = targetRef?.current?.getBoundingClientRect() ?? null;
      setRing((prev) => {
        if (!rect || rect.width === 0) return null;
        return prev &&
          prev.left === rect.left &&
          prev.top === rect.top &&
          prev.width === rect.width
          ? prev
          : rect;
      });
    };
    measure();
    const tid = window.setInterval(measure, 200);
    return () => window.clearInterval(tid);
  }, [headerRef, targetRef, step.id]);

  return (
    <>
      {ring && (
        <div
          aria-hidden="true"
          className="tutorial-pulse-ring pointer-events-none fixed z-[28] rounded-2xl border-[3px]"
          style={{
            left: ring.left - 5,
            top: ring.top - 5,
            width: ring.width + 10,
            height: ring.height + 10,
            borderColor: moldDef.color,
          }}
        />
      )}
      <div
        className="pointer-events-none fixed inset-x-0 z-[29] flex justify-center px-3"
        style={{ top }}
      >
        <div
          role="region"
          aria-live="polite"
          aria-label={`First Dish, part ${step.chapter} of ${FIRST_DISH_CHAPTERS}: ${step.title}`}
          className={`pointer-events-auto w-full max-w-md rounded-2xl border bg-[#0f1520]/94 py-2.5 pl-4 pr-2 text-slate-100 shadow-2xl ${
            shaking ? 'tutorial-card-shake' : ''
          }`}
          style={{ borderColor: `${moldDef.color}80` }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5" aria-hidden="true">
              {Array.from({ length: FIRST_DISH_CHAPTERS }, (_, i) => {
                const n = i + 1;
                const isDone = n < step.chapter;
                const isNow = n === step.chapter;
                return (
                  <span
                    key={n}
                    className="block rounded-full transition-all duration-300"
                    style={{
                      width: isNow ? 14 : 8,
                      height: isNow ? 14 : 8,
                      backgroundColor:
                        isDone || isNow ? moldDef.color : 'transparent',
                      border: `1.5px solid ${
                        isDone || isNow ? moldDef.color : '#475569'
                      }`,
                      boxShadow: isNow ? `0 0 10px ${moldDef.color}` : 'none',
                    }}
                  />
                );
              })}
            </div>
            <button
              type="button"
              onClick={onSkip}
              className="-my-2 flex h-11 items-center px-3 text-xs font-medium text-slate-400 hover:text-slate-200"
            >
              Skip
            </button>
          </div>
          <p className="mt-0.5 pr-2 text-[15px] font-semibold leading-snug text-white">
            {step.goal}
            {counter && (
              <span
                className="ml-2 font-mono text-sm tabular-nums"
                style={{ color: moldDef.textColor }}
              >
                {counter}
              </span>
            )}
          </p>
          {note && (
            <p
              data-dish-note=""
              className="mt-1 pr-2 text-[13px] font-semibold leading-snug text-[color:var(--warn)]"
            >
              <RichText text={note} size={13} />
            </p>
          )}
        </div>
      </div>
    </>
  );
};

/** Shown once, when the tutorial Capital falls. */
export const FirstDishEndCard: React.FC<{
  moldDef: MoldDefinition;
  onPlay: () => void;
}> = ({ moldDef, onPlay }) => (
  <div
    role="dialog"
    aria-modal="true"
    aria-labelledby="first-dish-end-title"
    className="fixed inset-0 z-50 flex items-end justify-center bg-[#070a10]/70 p-4 pb-8 sm:items-center"
  >
    <div className="w-full max-w-sm rounded-3xl border border-white/12 bg-[#101724] p-6 text-center shadow-2xl">
      <h2
        id="first-dish-end-title"
        className="text-2xl font-extrabold tracking-tight"
        style={{ color: moldDef.textColor }}
      >
        The dish is yours
      </h2>
      <p className="mt-2 text-[15px] leading-relaxed text-slate-200">
        Now a whole slice of bread. Take their Capital, cover enough land, or
        lead on points at turn 50.
      </p>
      <button
        type="button"
        onClick={onPlay}
        className="mt-5 h-14 w-full rounded-2xl text-base font-extrabold tracking-wide transition-transform active:scale-[0.98]"
        style={{ backgroundColor: moldDef.color, color: moldDef.contrastText }}
      >
        Play a full game
      </button>
    </div>
  </div>
);
