import React, { useMemo } from 'react';
import { CONFIG, GameOverReason, MoldDefinition } from './rules';
import { ResourceIcon } from './icons';

export interface HistoryPoint {
  turn: number;
  you: number;
  rival: number;
}

/**
 * The moment that explains the result, in a few words: always one that went the winner's way, also
 * when the match was decided by a Capital or by spores and not by land. Null when there is none.
 */
export function describeTurningPoint(
  history: readonly HistoryPoint[],
  rivalName: string,
  won: boolean
): { turn: number; from: number; text: string } | null {
  if (history.length < 4) return null;
  const last = history[history.length - 1];
  const winnerSign = won ? 1 : -1;
  const winnerLeads = Math.sign(last.you - last.rival) === winnerSign;
  let flip: HistoryPoint | null = null;
  for (let i = 1; i < history.length; i++) {
    const a = history[i - 1].you - history[i - 1].rival;
    const b = history[i].you - history[i].rival;
    if (winnerLeads && Math.sign(b) === winnerSign && Math.sign(a) !== winnerSign) {
      flip = history[i];
    }
  }
  if (flip && flip.turn > 3) {
    return {
      turn: flip.turn,
      from: flip.turn,
      text: won ? 'you pulled ahead' : `${rivalName} pulled ahead`,
    };
  }
  // The few turns in a row that moved the lead most, as short as they can be
  let best: { from: number; turn: number; swing: number } | null = null;
  for (let i = 1; i < history.length; i++) {
    for (let j = i - 1; j >= Math.max(0, i - 4); j--) {
      const a = history[j];
      const b = history[i];
      const swing = winnerSign * (b.you - b.rival - (a.you - a.rival));
      // A point holds the board after the player's moves, before the rival's
      const from = won ? a.turn + 1 : a.turn;
      const turn = won ? b.turn : b.turn - 1;
      if (!best || swing > best.swing) best = { from, turn: Math.max(from, turn), swing };
    }
  }
  if (!best || best.swing < 3) return null;
  return {
    turn: best.turn,
    from: best.from,
    text: won ? 'your biggest push' : `${rivalName} broke away`,
  };
}

const W = 320;
const H = 132;

const HistoryGraph: React.FC<{
  history: readonly HistoryPoint[];
  goal: number;
  showGoal: boolean;
  playerDef: MoldDefinition;
  rivalDef: MoldDefinition;
  markTurn: number | null;
}> = ({ history, goal, showGoal, playerDef, rivalDef, markTurn }) => {
  const first = history[0].turn;
  const last = history[history.length - 1].turn;
  const top = Math.max(
    8,
    ...history.map((p) => Math.max(p.you, p.rival)),
    showGoal ? goal : 0
  );
  const x = (t: number) => 6 + ((t - first) / Math.max(1, last - first)) * (W - 44);
  const y = (v: number) => H - 18 - (v / top) * (H - 30);
  const line = (key: 'you' | 'rival') =>
    history.map((p, i) => `${i ? 'L' : 'M'}${x(p.turn).toFixed(1)} ${y(p[key]).toFixed(1)}`).join('');
  const area = (key: 'you' | 'rival') =>
    `${line(key)}L${x(last).toFixed(1)} ${H - 18}L${x(first)} ${H - 18}Z`;
  const end = history[history.length - 1];
  // Keep the two end labels apart when the colonies finish close together
  let yYou = y(end.you);
  let yRival = y(end.rival);
  if (Math.abs(yYou - yRival) < 15) {
    const mid = (yYou + yRival) / 2;
    const dir = end.you >= end.rival ? -1 : 1;
    yYou = mid + dir * 7.5;
    yRival = mid - dir * 7.5;
  }
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="block w-full overflow-visible"
      role="img"
      aria-label={`Hexes per turn. You ended with ${end.you}, ${rivalDef.name} with ${end.rival}.`}
    >
      <line x1="6" x2={W - 38} y1={H - 18} y2={H - 18} stroke="rgba(214,236,228,0.22)" />
      {showGoal && (
        <>
          <line
            x1="6"
            x2={W - 38}
            y1={y(goal)}
            y2={y(goal)}
            stroke="rgba(214,236,228,0.45)"
            strokeDasharray="3 5"
          />
          <text x="8" y={y(goal) - 4} fontSize="12" fontWeight="600" fill="#b9c8c2">
            goal
          </text>
        </>
      )}
      {markTurn !== null && (
        <line
          x1={x(markTurn)}
          x2={x(markTurn)}
          y1="8"
          y2={H - 18}
          stroke="#fff"
          strokeOpacity="0.55"
          strokeWidth="1.5"
          strokeDasharray="2 4"
        />
      )}
      <path d={area('rival')} fill={rivalDef.color} opacity="0.13" />
      <path d={area('you')} fill={playerDef.color} opacity="0.18" />
      <path d={line('rival')} fill="none" stroke={rivalDef.color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      <path d={line('you')} fill="none" stroke={playerDef.color} strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(last)} cy={y(end.rival)} r="4" fill={rivalDef.color} />
      <circle cx={x(last)} cy={y(end.you)} r="4.5" fill={playerDef.color} />
      <text x={x(last) + 9} y={yYou + 4.5} fontSize="14" fontWeight="800" fill={playerDef.textColor}>
        {end.you}
      </text>
      <text x={x(last) + 9} y={yRival + 4.5} fontSize="14" fontWeight="800" fill={rivalDef.textColor}>
        {end.rival}
      </text>
      <text x="6" y={H - 3} fontSize="12" fontWeight="600" fill="#93a49d">
        turn {first}
      </text>
      <text x={x(last)} y={H - 3} fontSize="12" fontWeight="600" textAnchor="end" fill="#93a49d">
        {last}
      </text>
    </svg>
  );
};

interface EndScreenProps {
  victory: boolean;
  reason: GameOverReason;
  turn: number;
  playerDef: MoldDefinition;
  rivalDef: MoldDefinition;
  playerHexes: number;
  rivalHexes: number;
  playerSpores: number;
  rivalSpores: number;
  playerPoints: number;
  rivalPoints: number;
  goalHexes: number;
  /** Somebody holds hexes that are not land: points count them, the hexes above do not. */
  hasNonLand: boolean;
  history: readonly HistoryPoint[];
  onPlayAgain: () => void;
  /** Playtest: the tester's questions come next, before anything else. */
  onQuestions?: () => void;
  onChangeMold: () => void;
  onFeedback?: () => void;
  /** A passing message, shown above the panel. */
  note?: React.ReactNode;
}

export const EndScreen: React.FC<EndScreenProps> = (p) => {
  const turning = useMemo(
    () => describeTurningPoint(p.history, p.rivalDef.name, p.victory),
    [p.history, p.rivalDef.name, p.victory]
  );
  const line = (() => {
    const rival = p.rivalDef.name;
    switch (p.reason) {
      case 'capture':
        return p.victory ? `You took ${rival}'s Capital.` : `${rival} took your Capital.`;
      case 'domination':
        return p.victory ? 'You grew over the bread first.' : `${rival} grew over the bread first.`;
      case 'consumed':
        return p.victory ? `Bacteria ate ${rival}'s Capital.` : 'Bacteria ate your Capital.';
      default:
        // The rules give a draw on points to the player
        if (p.playerPoints === p.rivalPoints) return 'Time is up. A tie goes to you.';
        return p.victory ? 'Time is up. You had more points.' : `Time is up. ${rival} had more points.`;
    }
  })();
  const byPoints = p.reason === 'time_up';
  const winner = p.victory ? p.playerDef : p.rivalDef;
  const rows = [
    { name: 'You', def: p.playerDef, hexes: p.playerHexes, spores: p.playerSpores, points: p.playerPoints },
    { name: p.rivalDef.name, def: p.rivalDef, hexes: p.rivalHexes, spores: p.rivalSpores, points: p.rivalPoints },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="game-over-title"
      className="fixed inset-0 z-30 flex flex-col items-center overflow-y-auto p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      style={{
        background: `radial-gradient(110% 60% at 50% 6%, ${winner.color}30 0%, transparent 70%), rgba(7,9,12,0.8)`,
      }}
    >
      {/* Auto margins, not alignment: a panel taller than the screen must scroll from its top */}
      <div className="mt-auto" />
      {p.note && <div className="mb-2 shrink-0">{p.note}</div>}
      <div className="agar rise-in w-full max-w-sm shrink-0 px-5 pb-4 pt-5 sm:mb-auto">
        <h2
          id="game-over-title"
          className="text-[34px] font-extrabold leading-none tracking-tight"
          style={{ color: winner.textColor }}
        >
          {p.victory ? 'Victory' : 'Defeat'}
        </h2>
        <p className="mt-2 text-[15px] font-semibold leading-snug text-white">{line}</p>

        {p.history.length >= 3 && (
          <div className="mt-4">
            <HistoryGraph
              history={p.history}
              goal={p.goalHexes}
              showGoal={p.reason === 'domination'}
              playerDef={p.playerDef}
              rivalDef={p.rivalDef}
              markTurn={turning?.turn ?? null}
            />
            {turning && (
              <p className="mt-1.5 text-[14px] font-semibold text-[color:var(--ink-soft)]">
                <span className="font-extrabold text-white">
                  {turning.from === turning.turn
                    ? `Turn ${turning.turn}`
                    : `Turns ${turning.from} to ${turning.turn}`}
                </span>: {turning.text}
              </p>
            )}
          </div>
        )}

        <table className="mt-4 w-full border-t border-white/10 text-[14px] tabular-nums">
          <thead>
            <tr className="text-right text-[12px] font-semibold text-[color:var(--ink-dim)]">
              <th className="pt-2 text-left font-semibold" />
              <th className="pt-2 font-semibold">Hexes</th>
              <th className="pt-2">
                <span className="inline-flex justify-end">
                  <ResourceIcon id="spores" size={15} />
                  <span className="sr-only">Spores</span>
                </span>
              </th>
              {byPoints && <th className="pt-2 font-semibold">Points</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name} className="text-right font-extrabold text-white">
                <td className="py-1 text-left" style={{ color: r.def.textColor }}>
                  {r.name}
                </td>
                <td>{r.hexes}</td>
                <td>{r.spores}</td>
                {byPoints && <td>{r.points}</td>}
              </tr>
            ))}
          </tbody>
        </table>
        {byPoints && (
          <p className="mt-1 text-[12px] text-[color:var(--ink-dim)]">
            {CONFIG.landScorePerHex} points a hex{p.hasNonLand ? ', land or not. ' : ', '}1 a spore, spent or not.
          </p>
        )}

        <button
          type="button"
          onClick={p.onQuestions ?? p.onPlayAgain}
          className="press blob-btn act-primary mt-4 flex h-[56px] w-full items-center justify-center text-[16px] font-extrabold tracking-wide"
        >
          {p.onQuestions ? 'Next' : 'Play again'}
        </button>
        <div className={p.onQuestions ? 'hidden' : 'mt-1.5 flex gap-2'}>
          {p.onFeedback && (
            <button
              type="button"
              onClick={p.onFeedback}
              className="press h-11 flex-1 text-[14px] font-bold text-[color:var(--ink-soft)]"
            >
              Feedback
            </button>
          )}
          <button
            type="button"
            onClick={p.onChangeMold}
            className="press h-11 flex-1 text-[14px] font-bold text-[color:var(--ink-soft)]"
          >
            Change mold
          </button>
        </div>
      </div>
    </div>
  );
};
