import React from 'react';
import { CONFIG, MoldDefinition } from './rules';
import { Amount, Glyph, ResourceIcon } from './icons';

interface ActionBarProps {
  playerDef: MoldDefinition;
  rivalDef: MoldDefinition;
  isRivalTurn: boolean;
  /** Tutorial or intro is holding the controls. */
  locked: boolean;
  /** The one side button a tutorial goal points at: it stays live while the rest is locked. */
  openControl?: 'yeast' | 'evolve' | null;
  endTurnEnabled: boolean;
  /** Nothing useful is left to do this turn. */
  ripe: boolean;
  onEndTurn: () => void;
  endTurnBtnRef: React.RefObject<HTMLButtonElement | null>;

  yeastVisible: boolean;
  yeastEnabled: boolean;
  yeastMode: boolean;
  yeastCount: number;
  yeastMax: number;
  onYeast: () => void;
  yeastBtnRef: React.RefObject<HTMLButtonElement | null>;

  evolveOpen: boolean;
  evolveReady: boolean;
  spores: number;
  /** Cheapest thing left to evolve; null when the tree is complete. */
  evolveGoal: number | null;
  onEvolve: () => void;
  evolveBtnRef: React.RefObject<HTMLButtonElement | null>;

  hasFerment: boolean;
  canFerment: boolean;
  onFerment: () => void;
}

const SIDE =
  'press blob-btn relative flex h-[56px] shrink-0 flex-col items-center justify-center gap-1 text-[13px] font-extrabold tracking-[0.03em] leading-none';

/** A strip of yeast cells: filled = alive on the board. */
const Cells: React.FC<{ count: number; max: number }> = ({ count, max }) => (
  <span className="flex items-center gap-[3px]">
    {Array.from({ length: max }).map((_, i) => (
      <span
        key={i}
        className="h-[7px] w-[9px] rounded-full"
        style={{
          backgroundColor: i < count ? '#f3e2b3' : 'transparent',
          boxShadow: `inset 0 0 0 1.5px ${i < count ? '#f3e2b3' : 'rgba(243,226,179,0.45)'}`,
        }}
      />
    ))}
  </span>
);

export const ActionBar: React.FC<ActionBarProps> = (p) => {
  const off = p.locked || p.isRivalTurn;
  const yeastLocked = p.locked && p.openControl !== 'yeast';
  const yeastOff = yeastLocked || p.isRivalTurn;
  const evolveLocked = p.locked && p.openControl !== 'evolve';
  const evolveOff = evolveLocked || p.isRivalTurn;
  const evolveFill =
    p.evolveGoal === null ? 1 : Math.min(1, p.spores / Math.max(1, p.evolveGoal));
  const sideOff = 'act-off !text-[#84948e]';

  return (
    <div className="pointer-events-auto flex items-stretch gap-2">
      {p.yeastVisible && (
        <button
          ref={p.yeastBtnRef}
          type="button"
          onClick={p.onYeast}
          disabled={!yeastLocked && p.isRivalTurn}
          aria-disabled={yeastLocked || (!p.yeastMode && !p.yeastEnabled) || undefined}
          aria-pressed={p.yeastMode}
          aria-label={p.yeastMode ? 'Cancel' : `Yeast ${p.yeastCount}/${p.yeastMax}`}
          className={`${SIDE} w-[74px] ${
            p.yeastMode ? '' : yeastOff || !p.yeastEnabled ? sideOff : ''
          }`}
          style={
            p.yeastMode
              ? { backgroundColor: '#f3e2b3', color: '#1c150a' }
              : !yeastOff && p.yeastEnabled
                ? {
                    color: '#f7e9c4',
                    background: 'linear-gradient(180deg, #2a261b 0%, #14140f 100%)',
                    boxShadow: 'inset 0 0 0 1.5px rgba(243,226,179,0.55)',
                  }
                : undefined
          }
        >
          {p.yeastMode ? (
            <>
              <Glyph id="close" size={18} stroke={2.6} />
              <span className="text-[12px]">CANCEL</span>
            </>
          ) : (
            <>
              <span>YEAST</span>
              <span className="flex items-center gap-1.5 text-[12px]">
                {CONFIG.yeastSpreadCost > 0 && (
                  <Amount id="sugar" value={CONFIG.yeastSpreadCost} size={12} />
                )}
                {p.yeastMax > 3 ? (
                  <span className="tabular-nums">
                    {p.yeastCount}/{p.yeastMax}
                  </span>
                ) : (
                  <Cells count={p.yeastCount} max={p.yeastMax} />
                )}
              </span>
            </>
          )}
        </button>
      )}

      {p.hasFerment && (
        <button
          type="button"
          onClick={p.onFerment}
          disabled={!p.locked && p.isRivalTurn}
          aria-disabled={p.locked || !p.canFerment || undefined}
          aria-label={`Ferment ${CONFIG.fermentSugarCost} Sugar into ${CONFIG.fermentSporeGain} Spores`}
          className={`${SIDE} w-[58px] ${off || !p.canFerment ? sideOff : ''}`}
          style={
            !off && p.canFerment
              ? {
                  color: '#fff',
                  background: 'linear-gradient(180deg, #2b2030 0%, #14101a 100%)',
                  boxShadow: 'inset 0 0 0 1.5px rgba(217,184,255,0.55)',
                }
              : undefined
          }
        >
          <span className="flex items-center gap-0.5 text-[12px] tabular-nums">
            {CONFIG.fermentSugarCost}
            <ResourceIcon id="sugar" size={12} />
          </span>
          <Glyph id="chevron" size={12} stroke={3} />
          <span className="flex items-center gap-0.5 text-[12px] tabular-nums">
            +{CONFIG.fermentSporeGain}
            <ResourceIcon id="spores" size={12} />
          </span>
        </button>
      )}

      <button
        ref={p.endTurnBtnRef}
        type="button"
        data-ripe={p.ripe || undefined}
        onClick={p.onEndTurn}
        disabled={p.isRivalTurn}
        aria-disabled={!p.endTurnEnabled || undefined}
        className={`press blob-btn flex h-[56px] min-w-0 flex-1 items-center justify-center px-1 text-[16px] font-extrabold tracking-[0.06em] ${
          p.isRivalTurn
            ? 'cursor-wait'
            : !p.endTurnEnabled
              ? 'act-off !text-[#84948e]'
              : p.ripe
                ? 'end-ripe'
                : 'end-quiet'
        }`}
        style={
          p.isRivalTurn
            ? {
                color: p.rivalDef.textColor,
                backgroundColor: '#0f1518',
                boxShadow: `inset 0 0 0 1.5px ${p.rivalDef.color}77`,
              }
            : undefined
        }
      >
        {p.isRivalTurn ? (
          <span className="thirst truncate text-[14px] font-bold tracking-normal">
            {p.rivalDef.name} grows
          </span>
        ) : (
          'END TURN'
        )}
      </button>

      <button
        ref={p.evolveBtnRef}
        type="button"
        onClick={p.onEvolve}
        disabled={!evolveLocked && p.isRivalTurn}
        aria-disabled={evolveLocked || undefined}
        className={`${SIDE} w-[78px] ${evolveOff ? sideOff : ''}`}
        style={
          evolveOff
            ? undefined
            : p.evolveReady || p.evolveOpen
              ? {
                  color: '#fff',
                  background: 'linear-gradient(180deg, #38294a 0%, #1a1424 100%)',
                  boxShadow:
                    'inset 0 0 0 2px #d9b8ff, 0 0 20px -6px rgba(217,184,255,0.9)',
                }
              : {
                  color: 'var(--ink)',
                  background: 'linear-gradient(180deg, #1c2326 0%, #101619 100%)',
                  boxShadow: 'inset 0 0 0 1.5px rgba(214,236,228,0.22)',
                }
        }
      >
        <span>EVOLVE</span>
        {p.evolveGoal !== null && (
          <span className="flex items-center gap-1 text-[12px] font-bold tabular-nums" aria-hidden="true">
            <ResourceIcon id="spores" size={12} />
            {p.evolveReady ? (
              <span className="text-[#e6d0ff]">ready</span>
            ) : (
              <span className="relative h-[6px] w-[34px] overflow-hidden rounded-full bg-black/70">
                <span
                  className="absolute inset-y-0 left-0 rounded-full bg-[#b48ee6]"
                  style={{ width: `${evolveFill * 100}%` }}
                />
              </span>
            )}
          </span>
        )}
      </button>
    </div>
  );
};

/** The whole yeast lesson: which side of the border you tap decides what it becomes. */
export const YeastHint: React.FC<{
  canLeech: boolean;
  canBiofilm: boolean;
  /** Why the hex the player was looking at cannot take a yeast. */
  why?: string | null;
}> = ({ canLeech, canBiofilm, why = null }) => (
  <div
    role="status"
    data-yeast-hint=""
    className="agar rise-in pointer-events-none flex flex-wrap items-center justify-center gap-x-4 gap-y-1 px-3 py-2.5 text-[13px] font-bold"
  >
    <span className={`flex items-center gap-1.5 ${canLeech ? '' : 'opacity-45'}`}>
      <Glyph id="leech" size={18} className="text-[#ff8f84]" />
      Leech on theirs
    </span>
    <span className={`flex items-center gap-1.5 ${canBiofilm ? '' : 'opacity-45'}`}>
      <Glyph id="biofilm" size={18} className="text-[#5fe3d0]" />
      Biofilm on yours
    </span>
    {(why || !canLeech || !canBiofilm) && (
      <span
        data-yeast-why=""
        className="w-full text-center font-semibold leading-snug text-[color:var(--ink-soft)]"
      >
        {why ??
          (canLeech
            ? 'No free hex of yours touches the rival'
            : 'No free rival hex touches yours')}
      </span>
    )}
  </div>
);
