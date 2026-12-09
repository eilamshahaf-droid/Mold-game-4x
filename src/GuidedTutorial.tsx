import React, { useEffect, useState } from 'react';
import { AxialCoord, MoldDefinition } from './rules';
import type { CoordProjector } from './Tutorial';

export type GuidedStepNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export const TUTORIAL_SHOW_ME_DELAY_MS = 20_000;
export const TUTORIAL_SHOW_ME_WRONG_TAPS = 3;
export const TUTORIAL_SKIP_STEP_DELAY_MS = 45_000;

export function getTutorialSafetyValveState(
  elapsedMs: number,
  wrongTaps: number
): { showShowMe: boolean; showSkipStep: boolean } {
  return {
    showShowMe:
      elapsedMs >= TUTORIAL_SHOW_ME_DELAY_MS ||
      wrongTaps >= TUTORIAL_SHOW_ME_WRONG_TAPS,
    showSkipStep: elapsedMs >= TUTORIAL_SKIP_STEP_DELAY_MS,
  };
}

export interface GuidedStepInfo {
  step: GuidedStepNumber;
  /** On step 6, 'end_turn' waits for END TURN; 'watch_rival' pulses the race bar after rival moves. */
  step6Phase: 'end_turn' | 'watch_rival';
  /** Number of claims completed during step 2 (0..2). */
  step2ClaimsDone: number;
  /** Target hex key on step 1 or step 4. */
  targetHexKey: string | null;
  /** Target hex coordinate(s) to spotlight & point at. */
  targetHexCoords: AxialCoord[];
  /** Optional DOM element ref currently spotlighted (CLAIM, BUILD, END TURN, Race Bar). */
  targetDomRef?: React.RefObject<HTMLElement | null>;
  /** Whether the player has already selected a valid hex (so arrow moves to action button). */
  hexSelected: boolean;
  /** Whether this is the player's first game (no Skip tutorial button allowed). */
  isFirstGame: boolean;
  /** True on touch devices, false on mouse/desktop devices. */
  isTouchDevice: boolean;
  /** Incrementing token to shake the step card on wrong tap. */
  shakeToken: number;
  /** Wrong taps made during the current step / sub-progress. */
  wrongTapsOnStep: number;
  /** Changes whenever the player advances to a new step or makes progress within a step. */
  stepProgressKey: string;
}

interface SpotlightRect {
  x: number;
  y: number;
  w: number;
  h: number;
  rx: number;
}

interface SpotlightCircle {
  cx: number;
  cy: number;
  r: number;
}

interface ComputedOverlay {
  vw: number;
  vh: number;
  cardTop: number;
  circles: SpotlightCircle[];
  rects: SpotlightRect[];
  arrowPoint: { x: number; y: number; direction: 'down' | 'up' } | null;
}

interface GuidedTutorialOverlayProps {
  info: GuidedStepInfo;
  moldDef: MoldDefinition;
  headerRef: React.RefObject<HTMLElement | null>;
  projectCoordRef: React.MutableRefObject<CoordProjector | null>;
  onWrongTap: () => void;
  onContinueStep6: () => void;
  onFinishStep7: () => void;
  onSkipTutorial: () => void;
  onShowMe: () => void;
  onSkipStep: () => void;
}

export function formatTouchVerb(text: string, isTouch: boolean): string {
  if (isTouch) return text;
  return text.replace(/\bTap\b/g, 'Click').replace(/\btap\b/g, 'click');
}

function getStepCopy(info: GuidedStepInfo): {
  title: string;
  body: string;
  counterBadge?: string;
} {
  const tap = info.isTouchDevice ? 'Tap' : 'Click';
  switch (info.step) {
    case 1:
      return {
        title: 'Claim your first hex',
        body: info.hexSelected
          ? `Now ${tap.toLowerCase()} CLAIM to spread onto this hex.`
          : `${tap} the glowing hex, then CLAIM.`,
      };
    case 2:
      return {
        title: 'Keep spreading',
        body: 'Claim 2 more hexes. Each claim costs a bit more.',
        counterBadge: `${Math.min(2, info.step2ClaimsDone)}/2`,
      };
    case 3:
      return {
        title: 'End your turn',
        body: 'Out of moves? END TURN to collect income.',
      };
    case 4:
      return {
        title: 'Build to grow faster',
        body: info.hexSelected
          ? `Pick a building below to boost your income.`
          : `Buildings boost your income so you can claim more. ${tap} your hex, then BUILD.`,
      };
    case 5:
      return {
        title: "Don't waste Sugar",
        body: 'You still have Sugar. Spend it all on claims!',
      };
    case 6:
      return info.step6Phase === 'end_turn'
        ? {
            title: 'Watch the rival',
            body: `${tap} END TURN and see what the rival mold does.`,
          }
        : {
            title: 'Watch the rival',
            body: 'The rival is spreading too. Stay ahead!',
          };
    case 7:
      return {
        title: "You're ready",
        body: 'Spread fast, build to help, and take the bread. Good luck!',
      };
  }
}

export const GuidedTutorialOverlay: React.FC<GuidedTutorialOverlayProps> = ({
  info,
  moldDef,
  headerRef,
  projectCoordRef,
  onWrongTap,
  onContinueStep6,
  onFinishStep7,
  onSkipTutorial,
  onShowMe,
  onSkipStep,
}) => {
  const [overlay, setOverlay] = useState<ComputedOverlay | null>(null);
  const [shaking, setShaking] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    setElapsedMs(0);
    const showMeTid = window.setTimeout(() => {
      setElapsedMs((prev) => Math.max(prev, TUTORIAL_SHOW_ME_DELAY_MS));
    }, TUTORIAL_SHOW_ME_DELAY_MS);
    const skipStepTid = window.setTimeout(() => {
      setElapsedMs((prev) => Math.max(prev, TUTORIAL_SKIP_STEP_DELAY_MS));
    }, TUTORIAL_SKIP_STEP_DELAY_MS);
    return () => {
      window.clearTimeout(showMeTid);
      window.clearTimeout(skipStepTid);
    };
  }, [info.stepProgressKey]);

  useEffect(() => {
    if (info.shakeToken === 0) return;
    setShaking(true);
    const tid = window.setTimeout(() => setShaking(false), 380);
    return () => window.clearTimeout(tid);
  }, [info.shakeToken]);

  useEffect(() => {
    let rafId = 0;
    let lastSig = '';

    const compute = () => {
      if (typeof window === 'undefined') return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const headerBottom =
        headerRef.current?.getBoundingClientRect().bottom ?? 96;
      const cardTop = Math.round(headerBottom + 8);
      const circles: SpotlightCircle[] = [];
      const rects: SpotlightRect[] = [];
      let arrowPoint: ComputedOverlay['arrowPoint'] = null;

      // Project spotlighted map hexes
      if (projectCoordRef.current && info.targetHexCoords.length > 0) {
        for (const coord of info.targetHexCoords) {
          const p = projectCoordRef.current(coord);
          const r = Math.max(24, Math.min(54, p.radiusPx * 1.06));
          circles.push({ cx: p.x, cy: p.y, r });
        }
        if (!info.hexSelected && circles.length > 0) {
          const primary = circles[0];
          const placeBelow = primary.cy < cardTop + 125;
          arrowPoint = {
            x: primary.cx,
            y: placeBelow ? primary.cy + primary.r + 12 : primary.cy - primary.r - 12,
            direction: placeBelow ? 'up' : 'down',
          };
        }
      }

      // Spotlighted DOM button / bar
      const domEl = info.targetDomRef?.current ?? null;
      if (domEl) {
        const rect = domEl.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const pad = 6;
          rects.push({
            x: rect.left - pad,
            y: rect.top - pad,
            w: rect.width + pad * 2,
            h: rect.height + pad * 2,
            rx: 12,
          });
          // Point arrow directly at the DOM button when hex is already selected or step targets a button/bar
          if (
            info.hexSelected ||
            info.step === 3 ||
            info.step === 6
          ) {
            const placeBelow = rect.top < 150;
            arrowPoint = {
              x: rect.left + rect.width / 2,
              y: placeBelow ? rect.bottom + 14 : rect.top - 14,
              direction: placeBelow ? 'up' : 'down',
            };
          }
        }
      }

      const sig = `${vw}x${vh}|${cardTop}|${circles
        .map((c) => `${Math.round(c.cx)},${Math.round(c.cy)},${Math.round(c.r)}`)
        .join(';')}|${rects
        .map(
          (r) =>
            `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.w)},${Math.round(r.h)}`
        )
        .join(';')}|${
        arrowPoint
          ? `${Math.round(arrowPoint.x)},${Math.round(arrowPoint.y)},${arrowPoint.direction}`
          : ''
      }`;
      if (sig !== lastSig) {
        lastSig = sig;
        setOverlay({ vw, vh, cardTop, circles, rects, arrowPoint });
      }
      rafId = requestAnimationFrame(compute);
    };

    rafId = requestAnimationFrame(compute);
    return () => cancelAnimationFrame(rafId);
  }, [
    info.step,
    info.step6Phase,
    info.hexSelected,
    info.targetDomRef,
    info.targetHexCoords,
    headerRef,
    projectCoordRef,
  ]);

  const copy = getStepCopy(info);
  const isModalStep =
    info.step === 7 || (info.step === 6 && info.step6Phase === 'watch_rival');
  const { showShowMe, showSkipStep } = getTutorialSafetyValveState(
    elapsedMs,
    info.wrongTapsOnStep
  );

  return (
    <>
      {/* Soft dark spotlight mask (pointer-events-none so canvas pan/zoom and valid target taps still work; invalid taps trigger wrongTap via App) */}
      {overlay && (
        <svg
          className="pointer-events-none fixed inset-0 z-[18] h-full w-full"
          width={overlay.vw}
          height={overlay.vh}
          aria-hidden="true"
        >
          <defs>
            <mask id="guided-tutorial-spotlight-mask">
              <rect
                x="0"
                y="0"
                width={overlay.vw}
                height={overlay.vh}
                fill="white"
              />
              {overlay.circles.map((c, idx) => (
                <circle key={`c-${idx}`} cx={c.cx} cy={c.cy} r={c.r} fill="black" />
              ))}
              {overlay.rects.map((r, idx) => (
                <rect
                  key={`r-${idx}`}
                  x={r.x}
                  y={r.y}
                  width={r.w}
                  height={r.h}
                  rx={r.rx}
                  fill="black"
                />
              ))}
            </mask>
          </defs>

          <rect
            x="0"
            y="0"
            width={overlay.vw}
            height={overlay.vh}
            fill="rgba(6, 9, 15, 0.56)"
            mask="url(#guided-tutorial-spotlight-mask)"
          />

          {/* Pulsing highlight ring around spotlighted DOM button/bar */}
          {overlay.rects.map((r, idx) => (
            <rect
              key={`ring-r-${idx}`}
              x={r.x}
              y={r.y}
              width={r.w}
              height={r.h}
              rx={r.rx}
              fill="none"
              stroke={moldDef.color}
              strokeWidth="2.5"
              className="tutorial-pulse-ring"
            />
          ))}
        </svg>
      )}

      {/* Bouncing arrow aimed right at the active target */}
      {overlay?.arrowPoint && !isModalStep && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed z-[28]"
          style={{
            left: `${Math.round(overlay.arrowPoint.x)}px`,
            top: `${Math.round(overlay.arrowPoint.y)}px`,
            transform:
              overlay.arrowPoint.direction === 'down'
                ? 'translate(-50%, -100%)'
                : 'translate(-50%, 0%)',
          }}
        >
          <div className="tutorial-bounce-arrow flex flex-col items-center">
            {overlay.arrowPoint.direction === 'down' ? (
              <svg width="28" height="28" viewBox="0 0 28 28">
                <path
                  d="M14 4 V21 M7 15 L14 23 L21 15"
                  fill="none"
                  stroke="#0b0d12"
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M14 4 V21 M7 15 L14 23 L21 15"
                  fill="none"
                  stroke="#fef08a"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            ) : (
              <svg width="28" height="28" viewBox="0 0 28 28">
                <path
                  d="M14 24 V7 M7 13 L14 5 L21 13"
                  fill="none"
                  stroke="#0b0d12"
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M14 24 V7 M7 13 L14 5 L21 13"
                  fill="none"
                  stroke="#fef08a"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </div>
        </div>
      )}

      {/* Click-blocker backdrop during step 6b & step 7 so user taps the card button */}
      {isModalStep && (
        <div
          onClick={onWrongTap}
          className="fixed inset-0 z-[27]"
          aria-hidden="true"
        />
      )}

      {/* Compact step card anchored cleanly at the top below the HUD & Race Bar so it never blocks bottom UI */}
      <div
        className="pointer-events-none fixed inset-x-0 z-[29] flex justify-center px-3 transition-[top] duration-200"
        style={{
          top: `${overlay?.cardTop ?? 104}px`,
        }}
      >
        <div
          role="region"
          aria-live="polite"
          aria-label={`Tutorial step ${info.step} of 7: ${copy.title}`}
          onClick={(e) => e.stopPropagation()}
          className={`pointer-events-auto w-full max-w-md rounded-xl border bg-[#111724]/96 px-4 py-3 text-slate-100 shadow-2xl backdrop-blur-md ${
            shaking ? 'tutorial-card-shake' : ''
          }`}
          style={{
            borderColor: `${moldDef.color}aa`,
            boxShadow: `0 14px 36px -8px rgba(0,0,0,0.85), 0 0 0 1px ${moldDef.color}40`,
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className="font-mono text-[11px] font-bold tabular-nums"
                style={{ color: moldDef.textColor }}
              >
                Step {info.step} of 7
              </span>
              <span className="text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="text-xs font-bold text-white sm:text-sm">
                {copy.title}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {copy.counterBadge && (
                <span
                  className="rounded-md border px-2 py-0.5 font-mono text-xs font-bold tabular-nums"
                  style={{
                    borderColor: `${moldDef.color}70`,
                    backgroundColor: `${moldDef.color}24`,
                    color: moldDef.textColor,
                  }}
                >
                  {copy.counterBadge}
                </span>
              )}
              {!info.isFirstGame && (
                <button
                  type="button"
                  onClick={onSkipTutorial}
                  className="text-[11px] font-medium text-slate-400 underline-offset-2 transition-colors hover:text-slate-200 hover:underline"
                >
                  Skip tutorial
                </button>
              )}
            </div>
          </div>

          <p className="mt-1 text-xs leading-relaxed text-slate-200 sm:text-[13px]">
            {copy.body}
          </p>

          {!isModalStep && (showShowMe || showSkipStep) && (
            <div className="mt-2.5 flex items-center justify-between gap-3 border-t border-slate-800/80 pt-2">
              {showShowMe ? (
                <button
                  type="button"
                  onClick={onShowMe}
                  className="rounded-lg px-3 py-1.5 text-xs font-bold tracking-wide transition-all hover:brightness-110 active:scale-[0.97]"
                  style={{
                    backgroundColor: moldDef.color,
                    color: moldDef.contrastText,
                  }}
                >
                  Show me
                </button>
              ) : (
                <span />
              )}
              {showSkipStep && (
                <button
                  type="button"
                  onClick={onSkipStep}
                  className="text-[11px] font-medium text-slate-400 underline-offset-2 transition-colors hover:text-slate-200 hover:underline"
                >
                  Skip this step
                </button>
              )}
            </div>
          )}

          {info.step === 6 && info.step6Phase === 'watch_rival' && (
            <div className="mt-2.5 flex justify-end">
              <button
                type="button"
                onClick={onContinueStep6}
                className="rounded-lg px-4 py-1.5 text-xs font-bold tracking-wide transition-all hover:brightness-110 active:scale-[0.97]"
                style={{
                  backgroundColor: moldDef.color,
                  color: moldDef.contrastText,
                }}
              >
                Next
              </button>
            </div>
          )}

          {info.step === 7 && (
            <div className="mt-2.5 flex justify-end">
              <button
                type="button"
                onClick={onFinishStep7}
                className="rounded-lg px-4 py-2 text-xs font-extrabold tracking-wide transition-all hover:brightness-110 active:scale-[0.97]"
                style={{
                  backgroundColor: moldDef.color,
                  color: moldDef.contrastText,
                }}
              >
                Start playing
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  );
};

interface SugarIncomeFlightProps {
  amount: number;
  targetRef: React.RefObject<HTMLElement | null>;
}

export const SugarIncomeFlight: React.FC<SugarIncomeFlightProps> = ({
  amount,
  targetRef,
}) => {
  const [coords, setCoords] = useState<{
    startX: number;
    startY: number;
    dx: number;
    dy: number;
  } | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const startX = window.innerWidth * 0.5;
    const startY = window.innerHeight * 0.52;
    const rect = targetRef.current?.getBoundingClientRect();
    const endX = rect ? rect.left + rect.width / 2 : 70;
    const endY = rect ? rect.top + rect.height / 2 : 24;
    setCoords({ startX, startY, dx: endX - startX, dy: endY - startY });
  }, [targetRef]);

  if (!coords) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed z-[45] tutorial-sugar-fly rounded-full border border-amber-300/80 bg-amber-950/95 px-3 py-1 font-mono text-sm font-extrabold tabular-nums text-amber-200 shadow-xl"
      style={
        {
          left: `${Math.round(coords.startX)}px`,
          top: `${Math.round(coords.startY)}px`,
          '--fly-dx': `${Math.round(coords.dx)}px`,
          '--fly-dy': `${Math.round(coords.dy)}px`,
        } as React.CSSProperties
      }
    >
      +{amount} Sugar
    </div>
  );
};
