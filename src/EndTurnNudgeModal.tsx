import React, { useState } from 'react';
import { CONFIG, MoldDefinition } from './rules';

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
  playerSpores: number;
  rivalSpores: number;
  turn: number;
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
  playerSpores,
  rivalSpores,
  turn,
  onClose,
}) => {
  if (!open) return null;

  const dominationPercent = Math.round(dominationFraction * 100);
  const goalHexes = Math.ceil(totalHabitable * dominationFraction);
  const playerPct =
    totalHabitable > 0 ? Math.round((playerHexes / totalHabitable) * 100) : 0;
  const rivalPct =
    totalHabitable > 0 ? Math.round((rivalHexes / totalHabitable) * 100) : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="win-conditions-title"
      onClick={onClose}
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#0b0d12]/80 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm overflow-hidden rounded-2xl border border-white/14 bg-[#121722] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <h2
            id="win-conditions-title"
            className="text-base font-bold tracking-tight text-white"
          >
            3 ways to win
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close win conditions"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-sm text-slate-400 hover:bg-white/10 hover:text-white"
          >
            ✕
          </button>
        </div>

        <div className="flex flex-col gap-3 p-4 text-xs leading-relaxed text-slate-200">
          <div className="rounded-xl border border-white/10 bg-[#0d1320] p-3">
            <div className="font-bold text-white">1. Capture the rival&apos;s Capital</div>
            <p className="mt-0.5 text-slate-400">
              Surround and conquer {rivalMoldDef.name}&apos;s Capital to win immediately.
            </p>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#0d1320] p-3">
            <div className="font-bold text-white">
              2. Domination ({dominationPercent}% of the bread)
            </div>
            <p className="mt-0.5 text-slate-400">
              Hold <span className="font-mono font-semibold text-white">{goalHexes}</span> of{' '}
              <span className="font-mono text-slate-200">{totalHabitable}</span> food hexes.
            </p>
            <div className="mt-1.5 flex items-center justify-between font-mono text-[11px] tabular-nums">
              <span style={{ color: playerMoldDef.textColor }}>
                You: {playerHexes} ({playerPct}%)
              </span>
              <span style={{ color: rivalMoldDef.textColor }}>
                {rivalMoldDef.name}: {rivalHexes} ({rivalPct}%)
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#0d1320] p-3">
            <div className="font-bold text-white">
              3. Highest Score at turn {CONFIG.turnLimit}
            </div>
            <p className="mt-0.5 text-slate-400">
              Score = Spores + {CONFIG.landScorePerHex} × hexes · Turn{' '}
              <span className="font-mono text-slate-200">{turn}/{CONFIG.turnLimit}</span> · Tie goes to you.
            </p>
            <div className="mt-1.5 flex flex-col gap-0.5 font-mono text-[11px] tabular-nums">
              <div className="flex items-center justify-between" style={{ color: playerMoldDef.textColor }}>
                <span>You: {playerSpores + playerHexes * CONFIG.landScorePerHex}</span>
                <span className="text-[10px] text-slate-400">
                  {playerSpores} Spores + {playerHexes * CONFIG.landScorePerHex} Land
                </span>
              </div>
              <div className="flex items-center justify-between" style={{ color: rivalMoldDef.textColor }}>
                <span>{rivalMoldDef.name}: {rivalSpores + rivalHexes * CONFIG.landScorePerHex}</span>
                <span className="text-[10px] text-slate-400">
                  {rivalSpores} Spores + {rivalHexes * CONFIG.landScorePerHex} Land
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="border-t border-white/10 p-3">
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-full items-center justify-center rounded-xl text-xs font-bold tracking-wide transition-all hover:brightness-110"
            style={{
              backgroundColor: playerMoldDef.color,
              color: playerMoldDef.contrastText,
            }}
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
};
