import React, { useEffect, useRef, useState } from 'react';
import { CONFIG, GameState, MoldDefinition, ResourceYield } from './rules';
import {
  Glyph,
  RESOURCE_COLORS,
  RESOURCE_NAMES,
  RESOURCE_ORDER,
  ResourceIcon,
  ResourceId,
} from './icons';
import { MoistureForecast, readBreakdown } from './readouts';

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '±0');

interface TopBarProps {
  gameState: GameState;
  net: ResourceYield;
  moisture: MoistureForecast;
  locked: boolean;
  isRivalTurn: boolean;
  onLockedTap: () => void;
  onOpenMenu: () => void;
  onOpenGuide?: () => void;
  onOpenDebug?: () => void;
  topBarRef: React.RefObject<HTMLDivElement | null>;
  sugarRef: React.RefObject<HTMLDivElement | null>;
  moistureRef: React.RefObject<HTMLDivElement | null>;
}

/** One line of help per resource, shown only when the player asks by tapping it. */
const RESOURCE_HINT: Record<ResourceId, string> = {
  sugar: 'Pays for growing, building and fighting.',
  moisture: 'Hexes drink every turn. Marsh and Dew Taps refill it.',
  spores: 'Pays for evolution. Counts as points at the end.',
};

export const TopBar: React.FC<TopBarProps> = ({
  gameState,
  net,
  moisture,
  locked,
  isRivalTurn,
  onLockedTap,
  onOpenMenu,
  onOpenGuide,
  onOpenDebug,
  topBarRef,
  sugarRef,
  moistureRef,
}) => {
  const [open, setOpen] = useState<ResourceId | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(null);
    };
    window.addEventListener('pointerdown', close, true);
    return () => window.removeEventListener('pointerdown', close, true);
  }, [open]);

  useEffect(() => {
    if (isRivalTurn) setOpen(null);
  }, [isRivalTurn]);

  const dry = gameState.isDrought;
  const turnsLeft = moisture.turnsLeft;
  const thirsty = dry || (turnsLeft !== null && turnsLeft <= 3);

  return (
    <div
      ref={(el) => {
        rootRef.current = el;
        topBarRef.current = el;
      }}
      className="pointer-events-auto relative"
    >
      <div className="mx-auto flex max-w-4xl items-stretch gap-0.5 pl-1.5 pr-1.5 pt-[max(2px,env(safe-area-inset-top))] sm:px-4">
        {RESOURCE_ORDER.map((id) => {
          const stock = gameState.resources[id];
          const delta = net[id];
          const isMoisture = id === 'moisture';
          const danger = isMoisture && thirsty;
          const falling = isMoisture && turnsLeft !== null;
          const full = isMoisture && stock >= CONFIG.moistureCap && delta >= 0;
          return (
            <div
              key={id}
              ref={id === 'sugar' ? sugarRef : isMoisture ? moistureRef : undefined}
            >
              <button
                type="button"
                data-hud={id}
                onClick={() => {
                  if (locked) {
                    onLockedTap();
                    return;
                  }
                  setOpen((cur) => (cur === id ? null : id));
                }}
                aria-expanded={open === id}
                aria-label={`${RESOURCE_NAMES[id]} ${stock}, ${signed(delta)} a turn${
                  falling ? `, dry in ${turnsLeft} turns` : ''
                }`}
                className={`press flex min-h-[48px] items-center gap-1.5 rounded-2xl px-1.5 text-left sm:px-3 ${
                  open === id ? 'bg-white/10' : ''
                }`}
              >
                <ResourceIcon id={id} size={21} />
                <span className="flex flex-col leading-none tabular-nums">
                  <span
                    key={stock}
                    className="number-pop origin-left whitespace-nowrap text-[17px] font-extrabold"
                    style={{ color: danger ? 'var(--danger-ink)' : '#fff' }}
                  >
                    {stock}
                  </span>
                  <span
                    className={`mt-[3px] flex items-center gap-1 whitespace-nowrap text-[12px] font-bold ${
                      danger ? 'thirst' : ''
                    }`}
                    style={{
                      color:
                        danger || delta < 0
                          ? danger
                            ? 'var(--danger)'
                            : 'var(--warn)'
                          : RESOURCE_COLORS[id],
                    }}
                  >
                    {dry && isMoisture ? 'dry' : full ? 'full' : signed(delta)}
                    {falling && !dry && (
                      <span className="inline-flex items-center gap-px">
                        <Glyph id="timer" size={11} stroke={2.4} />
                        {turnsLeft}
                      </span>
                    )}
                  </span>
                </span>
              </button>
            </div>
          );
        })}

        <div className="ml-auto flex items-center gap-1">
          <div className="flex flex-col items-end pr-0.5 leading-none tabular-nums">
            <span className="text-[12px] font-semibold text-[color:var(--ink-dim)]">Turn</span>
            <span className="mt-[3px] whitespace-nowrap text-[14px] font-extrabold text-white">
              {gameState.turn}
              <span className="text-[12px] font-semibold text-[color:var(--ink-dim)]">
                /{CONFIG.turnLimit}
              </span>
            </span>
          </div>
          {onOpenGuide && (
            <button
              type="button"
              onClick={onOpenGuide}
              aria-label="Open Field Guide"
              className="press flex h-11 w-9 items-center justify-center text-sm font-bold text-[color:var(--ink-soft)]"
            >
              ?
            </button>
          )}
          {onOpenDebug && (
            <button
              type="button"
              onClick={onOpenDebug}
              className="press h-11 rounded-lg px-1.5 text-[12px] text-[color:var(--ink-dim)]"
            >
              Debug
            </button>
          )}
          <button
            type="button"
            onClick={locked ? onLockedTap : onOpenMenu}
            disabled={isRivalTurn}
            aria-disabled={locked || undefined}
            aria-label="Menu"
            className={`press flex h-11 w-11 items-center justify-center rounded-2xl text-[color:var(--ink)] ${
              locked ? 'opacity-40' : 'disabled:opacity-50'
            }`}
          >
            <Glyph id="menu" size={23} stroke={2.2} />
          </button>
        </div>
      </div>

      {open && (
        <ResourcePopover
          id={open}
          gameState={gameState}
          net={net[open]}
          turnsLeft={open === 'moisture' ? turnsLeft : null}
        />
      )}
    </div>
  );
};

const ResourcePopover: React.FC<{
  id: ResourceId;
  gameState: GameState;
  net: number;
  turnsLeft: number | null;
}> = ({ id, gameState, net, turnsLeft }) => {
  const lines = readBreakdown(gameState, id, net);
  return (
    <div
      role="dialog"
      aria-label={RESOURCE_NAMES[id]}
      className="agar drop-in absolute left-2 right-2 top-full z-30 mt-1 max-w-sm px-4 py-3 sm:left-6"
    >
      <div className="flex items-center gap-2">
        <ResourceIcon id={id} size={20} />
        <h3 className="text-[15px] font-extrabold">{RESOURCE_NAMES[id]}</h3>
        <span
          className="ml-auto text-[15px] font-extrabold tabular-nums"
          style={{ color: net < 0 ? 'var(--warn)' : RESOURCE_COLORS[id] }}
        >
          {signed(net)} a turn
        </span>
      </div>
      <ul className="mt-2 flex flex-col gap-1">
        {lines.map((l) => (
          <li key={l.label} className="flex items-center gap-2 text-[13px]">
            <span className="text-[color:var(--ink-soft)]">{l.label}</span>
            <span className="h-px flex-1 bg-white/10" />
            <span
              className="font-bold tabular-nums"
              style={{ color: l.amount < 0 ? 'var(--warn)' : '#fff' }}
            >
              {signed(l.amount)}
            </span>
          </li>
        ))}
        {lines.length === 0 && (
          <li className="text-[13px] text-[color:var(--ink-soft)]">Nothing yet</li>
        )}
      </ul>
      {turnsLeft !== null && !gameState.isDrought && (
        <p className="mt-2 text-[13px] font-bold text-[color:var(--warn)]">
          Dry in {turnsLeft} {turnsLeft === 1 ? 'turn' : 'turns'}
        </p>
      )}
      <p className="mt-2 text-[12px] leading-snug text-[color:var(--ink-dim)]">
        {RESOURCE_HINT[id]}
      </p>
    </div>
  );
};

/* ---------------------------------------------------------------- territory race */

interface RaceBarProps {
  playerDef: MoldDefinition;
  rivalDef: MoldDefinition;
  playerHexes: number;
  rivalHexes: number;
  goalHexes: number;
  playerPoints: number;
  rivalPoints: number;
  turn: number;
  popToken: number;
  attention: boolean;
  onOpen: () => void;
  barRef: React.RefObject<HTMLButtonElement | null>;
}

/** A colony front creeping toward the goal: flat tail, branching tip. */
const Lane: React.FC<{ color: string; fraction: number; seed: number }> = ({
  color,
  fraction,
  seed,
}) => {
  const pct = Math.max(2.5, Math.min(100, fraction * 100));
  const flip = seed % 2 === 0 ? 1 : -1;
  return (
    <div className="relative h-[9px] w-full rounded-full bg-[#050708] shadow-[inset_0_1px_2px_rgba(0,0,0,0.9),0_1px_0_rgba(203,238,224,0.1)]">
      <div
        className="lane-grow absolute inset-y-0 left-0 rounded-l-full rounded-r-[5px]"
        style={{
          width: `${pct}%`,
          backgroundColor: color,
          backgroundImage:
            'linear-gradient(180deg, rgba(255,255,255,0.4) 0%, transparent 45%, rgba(0,0,0,0.3) 100%)',
        }}
      >
        {pct < 95 && (
          <svg
            width="17"
            height="13"
            viewBox="0 0 17 13"
            className="absolute -right-[13px] top-1/2 -translate-y-1/2"
            style={{ transform: `translateY(-50%) scaleY(${flip})` }}
            aria-hidden="true"
          >
            <path
              d="M0 6.5c4-.5 6 .4 9-1.5l3.5-3M5 6.5c3 .3 5 1.5 7 4M9 5c2 .8 4 .3 7 .6"
              fill="none"
              stroke={color}
              strokeWidth="1.7"
              strokeLinecap="round"
            />
          </svg>
        )}
      </div>
    </div>
  );
};

export const RaceBar: React.FC<RaceBarProps> = ({
  playerDef,
  rivalDef,
  playerHexes,
  rivalHexes,
  goalHexes,
  playerPoints,
  rivalPoints,
  turn,
  popToken,
  attention,
  onOpen,
  barRef,
}) => {
  const goal = Math.max(1, goalHexes);
  const showPoints = turn >= CONFIG.turnLimit - 10;
  const rows = [
    { label: 'You', def: playerDef, hexes: playerHexes, points: playerPoints, seed: 1 },
    { label: 'Rival', def: rivalDef, hexes: rivalHexes, points: rivalPoints, seed: 2 },
  ];

  return (
    <div className="relative">
      <button
        ref={barRef}
        type="button"
        onClick={onOpen}
        aria-label={`Territory race: you ${playerHexes}, rival ${rivalHexes}, first to ${goalHexes} wins. Tap for ways to win.`}
        className={`pointer-events-auto block w-full text-left ${attention ? 'race-bar-pulse' : ''}`}
      >
        <div className="mx-auto flex min-h-[44px] max-w-4xl items-center gap-2.5 px-3 pb-2 sm:px-6">
          <div className="flex min-w-0 flex-1 flex-col gap-[5px]">
            {rows.map((r) => (
              <div key={r.label} className="flex items-center gap-2">
                <span className="flex w-[62px] shrink-0 items-baseline justify-between gap-1 text-[12px] font-bold leading-[14px]">
                  <span style={{ color: r.def.textColor }}>{r.label}</span>
                  <span
                    key={`${r.label}-${popToken}`}
                    className="number-pop text-[13px] font-extrabold tabular-nums text-white"
                  >
                    {r.hexes}
                  </span>
                </span>
                <Lane color={r.def.color} fraction={r.hexes / goal} seed={r.seed} />
                {showPoints && (
                  <span className="w-[46px] shrink-0 whitespace-nowrap text-right text-[12px] font-bold leading-[14px] tabular-nums text-[color:var(--ink-soft)]">
                    {r.points} pt
                  </span>
                )}
              </div>
            ))}
          </div>
          {/* The goal: a clean plate at the end of both lanes */}
          <span className="relative flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full border-2 border-dashed border-[color:var(--rim-strong)] bg-[#0a0f11] text-[13px] font-extrabold tabular-nums text-white">
            {goalHexes}
          </span>
        </div>
      </button>
    </div>
  );
};

/** "Overextended" stays a small chip; tapping it opens its one-line meaning. */
export const StretchedChip: React.FC<{ who: 'you' | 'rival' }> = ({ who }) => {
  const [explain, setExplain] = useState(false);
  useEffect(() => {
    if (!explain) return;
    const tid = window.setTimeout(() => setExplain(false), 6000);
    return () => window.clearTimeout(tid);
  }, [explain]);
  return (
    <button
      type="button"
      onClick={() => setExplain((v) => !v)}
      aria-expanded={explain}
      className="press pointer-events-auto flex min-h-[44px] items-center px-2"
    >
      <span className="agar agar-warn flex items-center gap-1.5 px-2.5 py-1 text-[12px] font-bold text-[color:var(--warn)]">
        <Glyph id="stretched" size={15} />
        <span className="text-left leading-snug">
          {explain
            ? who === 'you'
              ? 'You are far ahead, so your hexes are easier to take.'
              : 'The rival is far ahead, so its hexes are easier to take.'
            : who === 'you'
              ? 'Overextended'
              : 'Rival overextended'}
        </span>
      </span>
    </button>
  );
};
