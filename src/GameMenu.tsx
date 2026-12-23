import React, { useState } from 'react';
import { Glyph } from './icons';

interface GameMenuProps {
  soundOn: boolean;
  onToggleSound?: (enabled: boolean) => void;
  musicOn: boolean;
  onToggleMusic?: (enabled: boolean) => void;
  reduceEffects: boolean;
  onToggleReduceEffects?: (enabled: boolean) => void;
  onOpenTestPanel?: () => void;
  onReturnToMenu?: () => void;
  onEndTest?: () => void;
  onClose: () => void;
}

const Toggle: React.FC<{
  label: string;
  hint?: string;
  on: boolean;
  onChange: (on: boolean) => void;
}> = ({ label, hint, on, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={on}
    onClick={() => onChange(!on)}
    className="press flex min-h-[52px] w-full items-center justify-between gap-3 px-1 text-left"
  >
    <span>
      <span className="block text-[16px] font-bold text-white">{label}</span>
      {hint && <span className="block text-[12px] text-[color:var(--ink-dim)]">{hint}</span>}
    </span>
    <span
      className="relative h-7 w-12 shrink-0 rounded-full transition-colors"
      style={{
        backgroundColor: on ? 'var(--mold)' : 'rgba(214,236,228,0.12)',
        boxShadow: 'inset 0 0 0 1.5px rgba(214,236,228,0.28)',
      }}
    >
      <span
        className="absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-[left]"
        style={{ left: on ? 24 : 4 }}
      />
    </span>
  </button>
);

/** Ending the test cannot be taken back, so the first tap only asks. */
const EndTestButton: React.FC<{ onEnd: () => void }> = ({ onEnd }) => {
  const [askedAt, setAskedAt] = useState<number | null>(null);
  return (
    <button
      type="button"
      onClick={(e) => {
        if (askedAt === null) setAskedAt(e.timeStamp);
        else if (e.timeStamp - askedAt > 500) onEnd();
      }}
      className="press blob-btn h-[50px] flex-1 text-[15px] font-extrabold text-[color:var(--warn)]"
      style={{
        backgroundColor: askedAt === null ? '#251d14' : '#46331a',
        boxShadow: 'inset 0 0 0 1.5px rgba(255,193,99,0.6)',
      }}
    >
      {askedAt === null ? 'End test' : 'Sure? End it'}
    </button>
  );
};

/** The in-game menu of the playtest build: settings, test data, and the ways out. */
export const GameMenu: React.FC<GameMenuProps> = (p) => (
  <div
    role="dialog"
    aria-modal="true"
    aria-labelledby="game-menu-title"
    onClick={p.onClose}
    className="fixed inset-0 z-40 flex overflow-y-auto bg-[#07090c]/80 p-4"
  >
    <div onClick={(e) => e.stopPropagation()} className="agar rise-in m-auto w-full max-w-sm px-4 pb-4 pt-2">
      <div className="flex items-center justify-between">
        <h2 id="game-menu-title" className="px-1 text-[20px] font-extrabold text-white">
          Menu
        </h2>
        <button
          type="button"
          onClick={p.onClose}
          aria-label="Close menu"
          className="press -mr-2 flex h-11 w-11 items-center justify-center text-[color:var(--ink-soft)]"
        >
          <Glyph id="close" size={20} />
        </button>
      </div>

      <div className="mt-1 divide-y divide-white/10 border-y border-white/10">
        {p.onToggleSound && (
          <Toggle label="Sound" on={p.soundOn} onChange={p.onToggleSound} />
        )}
        {p.soundOn && p.onToggleMusic && (
          <Toggle label="Music" on={p.musicOn} onChange={p.onToggleMusic} />
        )}
        {p.onToggleReduceEffects && (
          <Toggle
            label="Reduce effects"
            hint="Less motion, less battery"
            on={p.reduceEffects}
            onChange={p.onToggleReduceEffects}
          />
        )}
        {p.onOpenTestPanel && (
          <button
            type="button"
            onClick={p.onOpenTestPanel}
            className="press flex min-h-[52px] w-full items-center justify-between px-1 text-left text-[16px] font-bold text-white"
          >
            Test data
            <Glyph id="chevron" size={18} className="-rotate-90 text-[color:var(--ink-dim)]" />
          </button>
        )}
      </div>

      <div className="mt-4 flex gap-2">
        {p.onReturnToMenu && (
          <button
            type="button"
            onClick={() => {
              p.onClose();
              p.onReturnToMenu?.();
            }}
            className="press blob-btn act-off h-[50px] flex-1 text-[15px] font-bold"
          >
            Leave match
          </button>
        )}
        {p.onEndTest && (
          <EndTestButton
            onEnd={() => {
              p.onClose();
              p.onEndTest?.();
            }}
          />
        )}
      </div>
      <button
        type="button"
        onClick={p.onClose}
        className="press blob-btn act-primary mt-2 h-[54px] w-full text-[16px] font-extrabold"
      >
        Keep growing
      </button>
    </div>
  </div>
);
