import React, { useState } from 'react';
import { CONFIG, MoldDefinition } from './rules';
import { Glyph, GlyphId, ResourceIcon } from './icons';

interface EndTurnNudgeModalProps {
  open: boolean;
  claimableCount: number;
  accentColor: string;
  accentContrastText: string;
  onKeepPlaying: (dontRemind: boolean) => void;
  onEndTurnAnyway: (dontRemind: boolean) => void;
}

export const EndTurnNudgeModal: React.FC<EndTurnNudgeModalProps> = ({
  open,
  claimableCount,
  accentColor,
  accentContrastText,
  onKeepPlaying,
  onEndTurnAnyway,
}) => {
  const [dontRemind, setDontRemind] = useState(false);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="end-turn-nudge-title"
      onClick={() => onKeepPlaying(dontRemind)}
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#0b0d12]/78 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl border border-white/14 bg-[#121722] p-5 shadow-2xl"
      >
        <h2
          id="end-turn-nudge-title"
          className="text-base font-bold tracking-tight text-white"
        >
          You can still claim {claimableCount}{' '}
          {claimableCount === 1 ? 'hex' : 'hexes'}.
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
          Spreading is how you win.
        </p>

        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => onKeepPlaying(dontRemind)}
            className="flex h-11 w-full items-center justify-center rounded-xl text-sm font-bold tracking-wide transition-all hover:brightness-110 active:scale-[0.985]"
            style={{
              backgroundColor: accentColor,
              color: accentContrastText,
            }}
          >
            Keep playing
          </button>
          <button
            type="button"
            onClick={() => onEndTurnAnyway(dontRemind)}
            className="flex h-10 w-full items-center justify-center rounded-xl border border-white/14 bg-white/6 text-xs font-semibold text-slate-200 transition-colors hover:bg-white/12 hover:text-white active:scale-[0.985]"
          >
            End turn anyway
          </button>
        </div>

        <label className="mt-3.5 flex cursor-pointer items-center gap-2 text-xs text-slate-400 hover:text-slate-200">
          <input
            type="checkbox"
            checked={dontRemind}
            onChange={(e) => setDontRemind(e.target.checked)}
            className="h-4 w-4 rounded border-white/25 bg-[#0d1320] accent-emerald-400"
          />
          <span>Don&apos;t remind me</span>
        </label>
      </div>
    </div>
  );
};

interface WinConditionsModalProps {
  open: boolean;
  playerMoldDef: MoldDefinition;
  rivalMoldDef: MoldDefinition;
  playerHexes: number;
  rivalHexes: number;
  totalHabitable: number;
  dominationFraction: number;
  playerPoints: number;
  rivalPoints: number;
  turn: number;
  /** Somebody holds hexes that are not land: points count them, the race does not. */
  hasNonLand: boolean;
  onClose: () => void;
}

export const WinConditionsModal: React.FC<WinConditionsModalProps> = ({
  open,
  playerMoldDef,
  rivalMoldDef,
  playerHexes,
  rivalHexes,
  totalHabitable,
  dominationFraction,
  playerPoints,
  rivalPoints,
  turn,
  hasNonLand,
  onClose,
}) => {
  if (!open) return null;

  const goalHexes = Math.ceil(totalHabitable * dominationFraction);

  const duel = (you: number, rival: number, full: number) => (
    <div className="mt-2 flex flex-col gap-1.5">
      {[
        { key: 'You', value: you, def: playerMoldDef },
        { key: 'Rival', value: rival, def: rivalMoldDef },
      ].map((r) => (
        <div key={r.key} className="flex items-center gap-2 text-[13px] font-bold">
          <span className="w-9" style={{ color: r.def.textColor }}>
            {r.key}
          </span>
          <span className="h-2 flex-1 overflow-hidden rounded-full bg-black/60">
            <span
              className="block h-full rounded-full"
              style={{
                width: `${Math.max(2, Math.min(100, (r.value / Math.max(1, full)) * 100))}%`,
                backgroundColor: r.def.color,
              }}
            />
          </span>
          <span className="w-9 text-right tabular-nums text-white">{r.value}</span>
        </div>
      ))}
    </div>
  );

  const ways: Array<{ glyph: GlyphId; title: string; body: React.ReactNode }> = [
    {
      glyph: 'land',
      title: `Hold ${goalHexes} hexes`,
      body: duel(playerHexes, rivalHexes, goalHexes),
    },
    {
      glyph: 'capital',
      title: `Take ${rivalMoldDef.name}'s Capital`,
      body: null,
    },
    {
      glyph: 'timer',
      title: `Lead on points after turn ${CONFIG.turnLimit}`,
      body: (
        <>
          <p className="mt-1 flex flex-wrap items-center gap-x-1 text-[13px] font-semibold text-[color:var(--ink-soft)]">
            {CONFIG.landScorePerHex} for each hex{hasNonLand ? ', land or not' : ''}, 1 for each
            <ResourceIcon id="spores" size={14} />
            <span className="sr-only">Spore</span>
            <span>spent or not</span>
            {turn < CONFIG.turnLimit && <span>· {CONFIG.turnLimit - turn} turns left</span>}
          </p>
          {duel(playerPoints, rivalPoints, Math.max(playerPoints, rivalPoints))}
        </>
      ),
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="win-conditions-title"
      onClick={onClose}
      className="fixed inset-0 z-40 flex overflow-y-auto bg-[#07090c]/80 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="agar rise-in m-auto w-full max-w-sm px-4 pb-4 pt-2"
      >
        <div className="flex items-center justify-between">
          <h2 id="win-conditions-title" className="text-[20px] font-extrabold text-white">
            3 ways to win
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close win conditions"
            className="press -mr-2 flex h-11 w-11 items-center justify-center text-[color:var(--ink-soft)]"
          >
            <Glyph id="close" size={20} />
          </button>
        </div>
        <ol className="divide-y divide-white/10">
          {ways.map((w) => (
            <li key={w.title} className="flex gap-3 py-3.5">
              <Glyph id={w.glyph} size={26} className="text-[color:var(--mold-text)]" />
              <div className="min-w-0 flex-1">
                <h3 className="text-[16px] font-extrabold leading-[26px] text-white">{w.title}</h3>
                {w.body}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
};
