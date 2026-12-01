import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AxialCoord, CONFIG, MoldDefinition } from './rules';

export type TutorialTipId =
  | 1
  | 2
  | 3
  | 4
  | 5
  | 6
  | 7
  | 8
  | 9
  | 10
  | 11
  | 12
  | 13
  | 14;

export interface TutorialTipDef {
  id: TutorialTipId;
  title: string;
  text: string;
}

export interface ScreenProjection {
  x: number;
  y: number;
  radiusPx: number;
}

export type CoordProjector = (coord: AxialCoord) => ScreenProjection;

const DROUGHT_COST_WORD =
  CONFIG.droughtCostMultiplier === 2
    ? 'double'
    : `${CONFIG.droughtCostMultiplier}x`;

const DOMINATION_PERCENT = Math.round(CONFIG.dominationFraction * 100);

export const TUTORIAL_TIPS: readonly TutorialTipDef[] = [
  {
    id: 1,
    title: 'Your Colony',
    text: 'You are a mold. Spread over the bread, outgrow the rival mold and survive the bacteria.',
  },
  {
    id: 2,
    title: 'Resources',
    text: 'Sugar pays for growing and building. Moisture keeps the colony alive: the bigger you are, the more you drink. Spores buy evolution and are your score.',
  },
  {
    id: 3,
    title: 'Claiming Hexes',
    text: 'Tap a glowing hex next to your colony, then CLAIM.',
  },
  {
    id: 4,
    title: 'Building Districts',
    text: 'Every claim costs more than the last. Tap one of your own hexes to BUILD. A Pin Forest on Seed Hills or a Dew Tap on Marsh gives more.',
  },
  {
    id: 5,
    title: 'Ending a Turn',
    text: 'Out of Sugar? END TURN. The rival moves, then the bacteria.',
  },
  {
    id: 6,
    title: 'Moisture & Drought',
    text: `Running dry. At 0 Moisture you lose a hex every turn and claims cost ${DROUGHT_COST_WORD}. Build a Dew Tap.`,
  },
  {
    id: 7,
    title: 'Bacteria',
    text: `Bacteria! A swarm eats one hex per turn. Tap a swarm that touches your colony and ATTACK, or build a Brush beside it. Destroying a nest gives ${CONFIG.nestDestroyReward} Spores.`,
  },
  {
    id: 8,
    title: 'Evolution',
    text: 'Spend Spores to EVOLVE. A trait is half price if you already live that way. Each card tells you how.',
  },
  {
    id: 9,
    title: 'Conquest',
    text: 'Front line. You can CONQUER an enemy hex when you own more of its neighbours than they do. They can do the same to you.',
  },
  {
    id: 10,
    title: 'How to Win',
    text: `Three ways to win: take the rival's Capital, own ${DOMINATION_PERCENT}% of the land, or have more Spores when the turns run out.`,
  },
  {
    id: 11,
    title: 'Starter & Yeast',
    text: 'You can build a Starter (Y). It raises Yeast Cells: short-lived units that eat hard ground or drain the rival.',
  },
  {
    id: 12,
    title: 'Moving Yeast',
    text: `Tap the cell to move it up to ${CONFIG.yeastMove} steps. It can go up to ${CONFIG.yeastOutRange} hexes outside your land, but out there it ages twice as fast.`,
  },
  {
    id: 13,
    title: 'Yeast Modes',
    text: "DIGEST: sit on Flour for Sugar, or next to Crust to break it into Crumb. LEECH: sit on the rival's border or inside it: their hexes there make half and are easier to conquer.",
  },
  {
    id: 14,
    title: 'Antibiotic Danger',
    text: "Careful: the rival's Brushes and Capital shoot yeast too.",
  },
];

export function getTutorialTipDef(id: TutorialTipId): TutorialTipDef {
  return TUTORIAL_TIPS[id - 1];
}

interface HowToPlayModalProps {
  open: boolean;
  accentColor: string;
  accentTextColor: string;
  accentContrastText: string;
  onClose: () => void;
}

export const HowToPlayModal: React.FC<HowToPlayModalProps> = ({
  open,
  accentColor,
  accentTextColor,
  accentContrastText,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="how-to-play-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b0d12]/82 p-3 sm:p-5 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[86dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#121722] shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3.5">
          <h2
            id="how-to-play-title"
            className="text-base font-bold tracking-tight text-white sm:text-lg"
          >
            How to play
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close how to play"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-sm text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
          >
            ✕
          </button>
        </div>

        <ol className="flex-1 space-y-2.5 overflow-y-auto p-4">
          {TUTORIAL_TIPS.map((tip) => (
            <li
              key={tip.id}
              className="flex items-start gap-3 rounded-xl border border-white/10 bg-[#171e2d]/90 p-3"
            >
              <span
                className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-xs font-bold tabular-nums"
                style={{
                  backgroundColor: `${accentColor}26`,
                  color: accentTextColor,
                  border: `1px solid ${accentColor}55`,
                }}
              >
                {tip.id}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  {tip.title}
                </div>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-100 sm:text-[13px]">
                  {tip.text}
                </p>
              </div>
            </li>
          ))}
        </ol>

        <div className="border-t border-white/10 p-3">
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-full items-center justify-center rounded-xl text-sm font-bold tracking-wide transition-all hover:brightness-110 active:scale-[0.985]"
            style={{
              backgroundColor: accentColor,
              color: accentContrastText,
            }}
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
};

export interface TutorialAnchorSpec {
  kind: 'dom' | 'map';
  domRef?: React.RefObject<HTMLElement | null>;
  fallbackDomRef?: React.RefObject<HTMLElement | null>;
  /** Fraction along DOM element's width to aim pointer (default 0.5). */
  domXFraction?: number;
  mapCoord?: AxialCoord | null;
  preferredSide: 'top' | 'bottom';
}

interface TutorialTipCardProps {
  tipId: TutorialTipId;
  moldDef: MoldDefinition;
  anchor: TutorialAnchorSpec;
  projectCoordRef: React.MutableRefObject<CoordProjector | null>;
  headerRef: React.RefObject<HTMLElement | null>;
  bottomHudRef: React.RefObject<HTMLDivElement | null>;
  onGotIt: () => void;
  onSkipTutorial: () => void;
}

interface ComputedLayout {
  left: number;
  top: number;
  arrowSide: 'top' | 'bottom';
  arrowLeft: number;
}

function clamp(val: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.max(min, Math.min(max, val));
}

export const TutorialTipCard: React.FC<TutorialTipCardProps> = ({
  tipId,
  moldDef,
  anchor,
  projectCoordRef,
  headerRef,
  bottomHudRef,
  onGotIt,
  onSkipTutorial,
}) => {
  const tip = getTutorialTipDef(tipId);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [layout, setLayout] = useState<ComputedLayout | null>(null);

  const computeLayout = useRef<() => ComputedLayout | null>(() => null);
  computeLayout.current = () => {
    if (typeof window === 'undefined') return null;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 12;
    const gap = 12;

    const cardRect = cardRef.current?.getBoundingClientRect();
    const cardW = cardRect && cardRect.width > 0 ? cardRect.width : Math.min(312, vw - margin * 2);
    const cardH = cardRect && cardRect.height > 0 ? cardRect.height : 128;

    const headerRect = headerRef.current?.getBoundingClientRect();
    const bottomRect = bottomHudRef.current?.getBoundingClientRect();
    const safeTop = headerRect ? headerRect.bottom + 8 : 64;
    const safeBottom = bottomRect && bottomRect.height > 0 ? bottomRect.top - 8 : vh - 80;

    let targetLeft = vw / 2;
    let targetRight = vw / 2;
    let targetTop = vh / 2;
    let targetBottom = vh / 2;
    let anchorX = vw / 2;
    let hasValidTarget = false;

    const domEl =
      anchor.kind === 'dom'
        ? anchor.domRef?.current ?? anchor.fallbackDomRef?.current ?? null
        : null;

    if (anchor.kind === 'dom' && domEl) {
      const r = domEl.getBoundingClientRect();
      if (r.width > 0 || r.height > 0) {
        targetLeft = r.left;
        targetRight = r.right;
        targetTop = r.top;
        targetBottom = r.bottom;
        const frac = anchor.domXFraction ?? 0.5;
        anchorX = r.left + r.width * frac;
        hasValidTarget = true;
      }
    } else if (anchor.kind === 'map' && anchor.mapCoord && projectCoordRef.current) {
      const proj = projectCoordRef.current(anchor.mapCoord);
      const r = Math.max(18, Math.min(46, proj.radiusPx * 0.92));
      targetLeft = proj.x - r;
      targetRight = proj.x + r;
      targetTop = proj.y - r;
      targetBottom = proj.y + r;
      anchorX = proj.x;
      hasValidTarget = true;
    }

    if (!hasValidTarget) {
      const left = clamp((vw - cardW) / 2, margin, vw - cardW - margin);
      const top = clamp(safeTop + 12, margin, Math.max(margin, safeBottom - cardH));
      return {
        left,
        top,
        arrowSide: anchor.preferredSide === 'bottom' ? 'top' : 'bottom',
        arrowLeft: cardW / 2,
      };
    }

    const left = clamp(anchorX - cardW / 2, margin, vw - cardW - margin);

    if (anchor.kind === 'dom') {
      let side = anchor.preferredSide;
      let top: number;

      if (side === 'bottom') {
        top = targetBottom + gap;
        if (top + cardH > vh - margin && targetTop - gap - cardH >= margin) {
          side = 'top';
          top = targetTop - gap - cardH;
        } else {
          top = clamp(top, margin, vh - cardH - margin);
        }
      } else {
        top = targetTop - gap - cardH;
        if (top < margin && targetBottom + gap + cardH <= vh - margin) {
          side = 'bottom';
          top = targetBottom + gap;
        } else {
          top = clamp(top, margin, vh - cardH - margin);
        }
      }

      const arrowSide: 'top' | 'bottom' = side === 'bottom' ? 'top' : 'bottom';
      const arrowLeft = clamp(anchorX - left, 18, cardW - 18);
      return { left, top, arrowSide, arrowLeft };
    }

    // Map-anchored card: keep within playable band between top HUD and bottom HUD
    const bandTop = clamp(safeTop, margin, vh - cardH - margin);
    const bandBottom = clamp(safeBottom - cardH, bandTop, vh - cardH - margin);

    const aboveTop = targetTop - gap - cardH;
    const belowTop = targetBottom + gap;

    let side: 'top' | 'bottom' = anchor.preferredSide;
    if (side === 'top') {
      if (aboveTop < bandTop && belowTop <= bandBottom) {
        side = 'bottom';
      }
    } else {
      if (belowTop > bandBottom && aboveTop >= bandTop) {
        side = 'top';
      }
    }

    const rawTop = side === 'top' ? aboveTop : belowTop;
    const top = clamp(rawTop, bandTop, bandBottom);

    // Arrow points from card toward the hex center
    const cardMidY = top + cardH / 2;
    const targetMidY = (targetTop + targetBottom) / 2;
    const arrowSide: 'top' | 'bottom' = targetMidY < cardMidY ? 'top' : 'bottom';
    const clampedTargetX = clamp(
      anchorX,
      Math.min(targetLeft, targetRight),
      Math.max(targetLeft, targetRight)
    );
    const arrowLeft = clamp(clampedTargetX - left, 18, cardW - 18);

    return { left, top, arrowSide, arrowLeft };
  };

  useLayoutEffect(() => {
    const next = computeLayout.current();
    if (next) setLayout(next);
  }, [tipId, anchor.kind, anchor.domRef, anchor.fallbackDomRef, anchor.domXFraction, anchor.mapCoord?.q, anchor.mapCoord?.r, anchor.preferredSide]);

  useEffect(() => {
    let rafId = 0;
    let lastKey = '';

    const tick = () => {
      const next = computeLayout.current();
      if (next) {
        const key = `${Math.round(next.left)},${Math.round(next.top)},${next.arrowSide},${Math.round(next.arrowLeft)}`;
        if (key !== lastKey) {
          lastKey = key;
          setLayout(next);
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const cardStyle: React.CSSProperties = layout
    ? {
        left: `${Math.round(layout.left)}px`,
        top: `${Math.round(layout.top)}px`,
        borderColor: `${moldDef.color}99`,
        boxShadow: `0 14px 36px -8px rgba(0, 0, 0, 0.78), 0 0 0 1px ${moldDef.color}38`,
      }
    : {
        left: '50%',
        top: '50%',
        transform: 'translate(-50%, -50%)',
        opacity: 0,
        borderColor: `${moldDef.color}99`,
      };

  return (
    <div className="pointer-events-none fixed inset-0 z-[25]">
      <div
        ref={cardRef}
        role="region"
        aria-label={`Tutorial tip ${tip.id}: ${tip.title}`}
        className="pointer-events-auto fixed w-[min(308px,calc(100vw-24px))] rounded-xl border bg-[#111724]/95 px-3.5 py-3 text-slate-100 backdrop-blur-md transition-opacity duration-150"
        style={cardStyle}
      >
        {/* Pointer triangle aimed at the target */}
        {layout && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute h-3 w-3 rotate-45 bg-[#111724]"
            style={
              layout.arrowSide === 'top'
                ? {
                    top: '-7px',
                    left: `${Math.round(layout.arrowLeft) - 6}px`,
                    borderTop: `1px solid ${moldDef.color}99`,
                    borderLeft: `1px solid ${moldDef.color}99`,
                  }
                : {
                    bottom: '-7px',
                    left: `${Math.round(layout.arrowLeft) - 6}px`,
                    borderBottom: `1px solid ${moldDef.color}99`,
                    borderRight: `1px solid ${moldDef.color}99`,
                  }
            }
          />
        )}

        <p className="text-xs leading-relaxed text-slate-100 sm:text-[13px]">
          {tip.text}
        </p>

        <div className="mt-2.5 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onSkipTutorial}
            className="text-[11px] font-medium text-slate-400 underline-offset-2 transition-colors hover:text-slate-200 hover:underline"
          >
            Skip tutorial
          </button>

          <button
            type="button"
            onClick={onGotIt}
            className="rounded-lg px-3 py-1.5 text-xs font-bold tracking-wide transition-all hover:brightness-110 active:scale-[0.97]"
            style={{
              backgroundColor: moldDef.color,
              color: moldDef.contrastText,
            }}
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
};
