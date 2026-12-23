import React, { useEffect, useRef, useState } from 'react';
import type { CoordProjector } from './Tutorial';
import { Glyph, RichText } from './icons';
import { BoardMark, TurnNotice, TurnReport, reportStops } from './turnReport';
import type { MoldDefinition } from './rules';

/** Short banner at the top of the map. Red = you lost land, amber = you are under attack. */
export const NoticeBanner: React.FC<{
  notice: TurnNotice;
  rivalDef: MoldDefinition;
  onJump: (mark: BoardMark) => void;
  onDismiss: () => void;
}> = ({ notice, rivalDef, onJump, onDismiss }) => {
  const loss = notice.tone === 'loss';
  const threat = notice.tone === 'threat';
  return (
    <div className="pointer-events-none flex justify-center px-2 pt-1.5">
      <button
        key={notice.id}
        type="button"
        role={loss ? 'alert' : 'status'}
        data-notice={notice.tone}
        onClick={() => (notice.mark ? onJump(notice.mark) : onDismiss())}
        className={`agar press drop-in pointer-events-auto flex min-h-[46px] max-w-md items-center gap-2.5 py-2 pl-3 pr-3.5 text-left ${
          loss ? 'agar-danger' : threat ? 'agar-warn' : ''
        }`}
      >
        {loss || threat ? (
          <Glyph
            id={loss ? 'loss' : 'hits'}
            size={22}
            className={loss ? 'text-[color:var(--danger)]' : 'text-[color:var(--warn)]'}
          />
        ) : (
          <span
            className="h-3 w-3 shrink-0 rounded-full"
            style={{ backgroundColor: rivalDef.color }}
            aria-hidden="true"
          />
        )}
        <span
          className={`min-w-0 leading-tight ${loss ? 'text-[15px] font-extrabold text-white' : 'text-[14px] font-bold'}`}
        >
          {notice.text}
        </span>
        {notice.mark && (
          <Glyph id="jump" size={18} className="ml-1 opacity-80" />
        )}
      </button>
    </div>
  );
};

/** Once per player, in the first turns: buildings exist, and this is where they go. */
export const FirstBuildingHint: React.FC<{
  onShow: () => void;
  onDismiss: () => void;
}> = ({ onShow, onDismiss }) => (
  <div className="flex justify-center">
    <div
      role="status"
      data-hint="first-building"
      className="agar rise-in pointer-events-auto flex items-center pl-1"
    >
      <button
        type="button"
        onClick={onShow}
        className="press flex min-h-[44px] items-center gap-2 py-1.5 pl-2.5 pr-1 text-left text-[13px] font-bold leading-snug"
      >
        You can afford a building. See where.
        <Glyph id="jump" size={16} className="shrink-0 opacity-80" />
      </button>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Close this hint"
        className="press flex h-11 w-11 shrink-0 items-center justify-center text-[color:var(--ink-dim)]"
      >
        <Glyph id="close" size={15} />
      </button>
    </div>
  </div>
);

/** One quiet line over the action bar. Tapping walks the camera through what happened. */
export const ReportStrip: React.FC<{
  report: TurnReport | null;
  flash: string | null;
  rivalDef: MoldDefinition;
  onVisit: (mark: BoardMark) => void;
}> = ({ report, flash, rivalDef, onVisit }) => {
  const [step, setStep] = useState(-1);
  useEffect(() => setStep(-1), [report]);

  if (flash) {
    return (
      <div className="flex min-h-[44px] items-center justify-center" role="status">
        <span className="agar rise-in px-3.5 py-1.5 text-[13px] font-bold">
          <RichText text={flash} size={14} />
        </span>
      </div>
    );
  }
  if (!report) return null;
  const stops = reportStops(report);
  const lost = report.lost.length;
  if (stops.length === 0 && report.rivalDelta === 0) return null;
  const next = stops.length > 0 ? (step + 1) % stops.length : -1;

  return (
    <div className="flex items-center justify-center">
      <button
        type="button"
        data-report="strip"
        disabled={stops.length === 0}
        onClick={() => {
          if (next < 0) return;
          setStep(next);
          onVisit(stops[next]);
        }}
        aria-label={`Last turn: rival ${report.rivalDelta >= 0 ? '+' : ''}${report.rivalDelta}${
          lost > 0 ? `, you lost ${lost}` : ''
        }. Tap to see where.`}
        className="press pointer-events-auto flex min-h-[44px] items-center px-2"
      >
        <span
          className={`agar flex items-center gap-2 px-3.5 py-1.5 text-[13px] font-bold tabular-nums ${
            lost > 0 ? 'agar-danger' : ''
          }`}
        >
          {report.rivalDelta !== 0 && (
            <span className="flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: rivalDef.color }}
                aria-hidden="true"
              />
              Rival {report.rivalDelta > 0 ? `+${report.rivalDelta}` : `−${-report.rivalDelta}`}
            </span>
          )}
          {lost > 0 && report.rivalDelta !== 0 && (
            <span className="opacity-50" aria-hidden="true">
              ·
            </span>
          )}
          {lost > 0 && (
            <span className="text-[color:var(--danger-ink)]">
              {report.rivalDelta !== 0 ? 'you' : 'You'} lost {lost}
            </span>
          )}
          {lost === 0 && report.rivalDelta === 0 && <span>Border changed</span>}
          {stops.length > 0 && (
            <span className="flex items-center gap-0.5 text-[12px] font-semibold text-[color:var(--ink-soft)]">
              {step >= 0 && stops.length > 1 && `${step + 1}/${stops.length}`}
              <Glyph id="jump" size={14} />
            </span>
          )}
        </span>
      </button>
    </div>
  );
};

/**
 * Rings on hexes the player just lost or that are under attack, and an arrow at the screen
 * edge when such a place is out of view. Positions follow the camera without re-rendering.
 */
export const BoardMarks: React.FC<{
  marks: readonly BoardMark[];
  projectCoordRef: React.MutableRefObject<CoordProjector | null>;
  headerRef: React.RefObject<HTMLElement | null>;
  bottomRef: React.RefObject<HTMLDivElement | null>;
  onJump: (mark: BoardMark) => void;
}> = ({ marks, projectCoordRef, headerRef, bottomRef, onJump }) => {
  const rings = useRef(new Map<string, SVGSVGElement>());
  const arrowRef = useRef<HTMLButtonElement | null>(null);
  const arrowTarget = useRef<BoardMark | null>(null);
  const [arrowTone, setArrowTone] = useState<BoardMark['tone'] | null>(null);

  useEffect(() => {
    if (marks.length === 0) {
      setArrowTone(null);
      return;
    }
    let raf = 0;
    let shown: BoardMark['tone'] | null = null;
    const place = () => {
      raf = requestAnimationFrame(place);
      const project = projectCoordRef.current;
      if (!project) return;
      const vw = window.innerWidth;
      const top = headerRef.current?.getBoundingClientRect().bottom ?? 96;
      const bottom = bottomRef.current?.getBoundingClientRect().top ?? window.innerHeight - 70;
      let off: { m: BoardMark; x: number; y: number } | null = null;
      for (const m of marks) {
        const p = project(m.coord);
        const el = rings.current.get(m.key);
        const inside = p.x > 0 && p.x < vw && p.y > top - 6 && p.y < bottom + 6;
        if (el) {
          const w = p.radiusPx * 2;
          el.style.width = `${w}px`;
          el.style.height = `${w}px`;
          el.style.transform = `translate(${p.x - w / 2}px, ${p.y - w / 2}px)`;
          el.style.visibility = inside ? 'visible' : 'hidden';
        }
        if (!inside && !off) off = { m, x: p.x, y: p.y };
      }
      arrowTarget.current = off?.m ?? null;
      const tone = off?.m.tone ?? null;
      if (tone !== shown) {
        shown = tone;
        setArrowTone(tone);
      }
      const arrow = arrowRef.current;
      if (off && arrow) {
        const ax = Math.max(30, Math.min(vw - 30, off.x));
        const ay = Math.max(top + 32, Math.min(bottom - 32, off.y));
        const angle = Math.atan2(off.y - ay, off.x - ax);
        arrow.style.transform = `translate(${ax - 26}px, ${ay - 26}px)`;
        const tip = arrow.firstElementChild as SVGElement | null;
        if (tip) tip.style.transform = `rotate(${angle}rad)`;
      }
    };
    raf = requestAnimationFrame(place);
    return () => cancelAnimationFrame(raf);
  }, [marks, projectCoordRef, headerRef, bottomRef]);

  if (marks.length === 0) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-[16] overflow-hidden">
      {marks.map((m) => (
        <svg
          key={m.key}
          ref={(el) => {
            if (el) rings.current.set(m.key, el);
            else rings.current.delete(m.key);
          }}
          viewBox="0 0 100 100"
          className="absolute left-0 top-0"
          style={{ visibility: 'hidden' }}
          aria-hidden="true"
        >
          <g className="mark-pulse" style={{ color: m.tone === 'loss' ? '#ff5647' : '#ffc163' }}>
            <path
              d="M50 5 89 27.5v45L50 95 11 72.5v-45Z"
              fill={m.tone === 'loss' ? 'rgba(255,60,46,0.26)' : 'rgba(255,193,99,0.12)'}
              stroke="#12060a"
              strokeWidth="13"
              strokeLinejoin="round"
            />
            <path
              d="M50 5 89 27.5v45L50 95 11 72.5v-45Z"
              fill="none"
              stroke="currentColor"
              strokeWidth="7"
              strokeLinejoin="round"
              strokeDasharray={m.tone === 'loss' ? undefined : '16 9'}
            />
          </g>
        </svg>
      ))}
      <button
        ref={arrowRef}
        type="button"
        data-edge-arrow=""
        aria-label="Show where it happened"
        onClick={() => arrowTarget.current && onJump(arrowTarget.current)}
        className={`absolute left-0 top-0 flex h-[52px] w-[52px] items-center justify-center rounded-full ${
          arrowTone ? 'pointer-events-auto' : 'invisible'
        }`}
        style={{ color: arrowTone === 'loss' ? '#ff5647' : '#ffc163' }}
      >
        <svg width="46" height="46" viewBox="0 0 46 46" aria-hidden="true">
          <path
            d="M44 23c-7-1-9-15-21-15a15 15 0 1 0 0 30c12 0 14-14 21-15Z"
            fill="#140b0d"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <path
            d="M14 23h15M23 16l7 7-7 7"
            fill="none"
            stroke="currentColor"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
    </div>
  );
};
